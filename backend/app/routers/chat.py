import logging
import json

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.agent.graph import run_agent, run_agent_stream
from app.dependencies.auth import get_current_user
from app.models.auth import UserRead
from app.db.database import get_db
from app.models.chat import ChatRequest, ChatResponse, ChatMessageCreate, ConversationCreate
from app.db.crud.chat import conversation_crud, chat_message_crud

router = APIRouter(prefix="/api/chat", tags=["chat"])
logger = logging.getLogger(__name__)

def format_agent_error(e: Exception) -> str:
    """Transform technical LLM errors into friendly Vietnamese messages."""
    msg = str(e).lower()
    if "503" in msg or "service unavailable" in msg or "high demand" in msg:
        return "Hệ thống AI đang bận hoặc quá tải (Lỗi 503), vui lòng thử lại sau giây lát."
    if "429" in msg or "quota" in msg or "rate limit" in msg:
        return "Hiện đã hết hạn mức sử dụng AI cho hôm nay, vui lòng quay lại sau."
    if "timeout" in msg:
        return "Quá trình xử lý mất quá nhiều thời gian, vui lòng thử lại."
    
    # Generic error mask
    return f"Đã xảy ra lỗi khi xử lý yêu cầu: {str(e)}"

def _sse_event(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False, default=str)}\n\n"


async def _ensure_conversation(
    db: AsyncSession,
    current_user: UserRead,
    request: ChatRequest,
) -> str:
    conversation_id = request.conversation_id
    if not conversation_id:
        title = request.message[:30] + ("..." if len(request.message) > 30 else "")
        conv = await conversation_crud.create(db, obj_in=ConversationCreate(
            title=title,
            user_id=current_user.id,
            datasource_id=request.datasource_id,
        ))
        conversation_id = conv.id
    return conversation_id


async def _persist_turn(
    db: AsyncSession,
    conversation_id: str,
    question: str,
    result: dict,
) -> None:
    await chat_message_crud.create(db, obj_in=ChatMessageCreate(
        conversation_id=conversation_id,
        role="user",
        content=question,
    ))
    await chat_message_crud.create(db, obj_in=ChatMessageCreate(
        conversation_id=conversation_id,
        role="assistant",
        content=result.get("final_answer", ""),
        reasoning_content=result.get("reasoning_content"),
        generated_sql=result.get("generated_sql", ""),
        native_sql=result.get("native_sql", ""),
        sql_results=result.get("sql_results", []),
        chart_config=result.get("chart_config"),
    ))

@router.post("", response_model=ChatResponse)
async def chat_with_data(
    request: ChatRequest,
    current_user: UserRead = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    try:
        conversation_id = await _ensure_conversation(db, current_user, request)

        # Run the LangGraph agent
        result = await run_agent(request.datasource_id, request.message, conversation_id)
        
        await _persist_turn(db, conversation_id, request.message, result)
        
        return ChatResponse(
            conversation_id=conversation_id,
            final_answer=result.get("final_answer", ""),
            reasoning_content=result.get("reasoning_content", ""),
            generated_sql=result.get("generated_sql", ""),
            native_sql=result.get("native_sql", ""),
            chart_config=result.get("chart_config"),
            sql_results=result.get("sql_results", [])
        )
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=format_agent_error(e)
        )


@router.post("/stream")
async def chat_with_data_stream(
    request: ChatRequest,
    current_user: UserRead = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    conversation_id = await _ensure_conversation(db, current_user, request)

    async def event_generator():
        try:
            yield _sse_event("status", {
                "step": "start", 
                "message": "Đang khởi tạo luồng xử lý...",
                "conversation_id": conversation_id
            })

            import asyncio
            
            q = asyncio.Queue()
            
            # Run the agent in a background task and push events to the queue
            async def run_agent_task():
                try:
                    async for event in run_agent_stream(
                        request.datasource_id, 
                        request.message, 
                        conversation_id
                    ):
                        await q.put(event)
                    # Mark end of stream
                    await q.put(None)
                except Exception as e:
                    logger.error(f"Error in background agent task: {e}")
                    await q.put(e)

            asyncio.create_task(run_agent_task())
            
            final_result: dict | None = None
            
            while True:
                try:
                    # Wait for an event from the queue. 
                    # If no event for 10s, send keep-alive but KEEP WAITING on the same task.
                    # We use wait_for on q.get(), which is safe here as it doesn't kill the background agent.
                    item = await asyncio.wait_for(q.get(), timeout=10.0)
                    
                    if item is None: # Success end
                        break
                    
                    if isinstance(item, Exception):
                        raise item

                    if item.get("type") == "status":
                        yield _sse_event("status", {
                            "step": item.get("step"),
                            "message": item.get("message"),
                        })
                    elif item.get("type") == "token":
                        yield _sse_event("token", {
                            "content": item.get("content", ""),
                        })
                    elif item.get("type") == "thought":
                        yield _sse_event("thought", {
                            "content": item.get("content", ""),
                        })
                    elif item.get("type") == "final":
                        final_result = item
                except asyncio.TimeoutError:
                    # Send an SSE comment to keep the connection alive (heartbeat)
                    yield ": keepalive\n\n"
                    continue

            if not final_result:
                raise RuntimeError("Agent stream finished without a final result - likely a crash in the background task")

            await _persist_turn(db, conversation_id, request.message, final_result)

            yield _sse_event("final", {
                "conversation_id": conversation_id,
                "final_answer": final_result.get("final_answer", ""),
                "reasoning_content": final_result.get("reasoning_content", ""),
                "generated_sql": final_result.get("generated_sql", ""),
                "native_sql": final_result.get("native_sql", ""),
                "sql_results": final_result.get("sql_results", []),
                "chart_config": final_result.get("chart_config"),
            })
        except Exception as e:
            error_msg = format_agent_error(e)
            logger.error(f"Chat stream error: {e}")
            # Lưu lại tin nhắn lỗi vào DB để người dùng vẫn thấy lịch sử
            try:
                await _persist_turn(db, conversation_id, request.message, {
                    "final_answer": f"⚠️ {error_msg}"
                })
            except Exception as persist_err:
                logger.error(f"Failed to persist error turn: {persist_err}")
                
            yield _sse_event("error", {"detail": error_msg})

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
