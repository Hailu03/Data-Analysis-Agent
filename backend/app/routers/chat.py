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
        generated_sql=result.get("generated_sql", ""),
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
            generated_sql=result.get("generated_sql", ""),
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
            yield _sse_event("status", {"step": "start", "message": "Đang khởi tạo luồng xử lý..."})

            final_result: dict | None = None
            async for event in run_agent_stream(
                request.datasource_id, 
                request.message, 
                conversation_id
            ):
                if event.get("type") == "status":
                    yield _sse_event("status", {
                        "step": event.get("step"),
                        "message": event.get("message"),
                    })
                elif event.get("type") == "token":
                    yield _sse_event("token", {
                        "content": event.get("content", ""),
                    })
                elif event.get("type") == "final":
                    final_result = event

            if not final_result:
                raise RuntimeError("Agent stream did not produce a final result")

            await _persist_turn(db, conversation_id, request.message, final_result)

            yield _sse_event("final", {
                "conversation_id": conversation_id,
                "final_answer": final_result.get("final_answer", ""),
                "generated_sql": final_result.get("generated_sql", ""),
                "sql_results": final_result.get("sql_results", []),
                "chart_config": final_result.get("chart_config"),
            })
        except Exception as e:
            yield _sse_event("error", {"detail": format_agent_error(e)})

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
