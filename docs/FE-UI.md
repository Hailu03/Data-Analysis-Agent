# Tài Liệu Mô Tả Giao Diện Frontend (FE-UI) - AI Data Agent

## 1. Tổng quan

Frontend được xây dựng bằng **React 19 + TypeScript**, bundled bởi **Vite 7**.  
Toàn bộ styling sử dụng **CSS Modules** (`.module.css`) kết hợp với **CSS Custom Properties** (design tokens) định nghĩa tập trung trong `src/index.css`.

**Tech stack:**
| Package | Phiên bản | Mục đích |
|---|---|---|
| React | 19 | UI framework |
| TypeScript | 5.x | Type safety |
| Vite | 7 | Dev server / bundler |
| lucide-react | latest | Icon library |
| CSS Modules | (built-in) | Scoped styling |

**Chạy dev server (local):**
```bash
cd frontend/
npm install
npm run dev        # http://localhost:5173
npm run build      # Production build → dist/
```

**Production (Docker):**  
Build multi-stage: Node 20 build → Nginx 1.27 serve. Nginx proxy `/api/*` → `backend:8000`.
```bash
docker compose up --build   # http://localhost
```

---

## 2. Cấu trúc thư mục

```
frontend/
├── Dockerfile                           ← Multi-stage: Node build → Nginx serve
├── nginx.conf                           ← SPA fallback + proxy /api/* → backend
├── public/
├── .env.local                           ← VITE_API_URL (gitignored, local dev only)
├── src/
│   ├── index.css                        ← Design tokens, base styles
│   ├── main.tsx                         ← Entry point
│   ├── App.tsx / App.module.css         ← Shell + AuthGate (login/register routing)
│   │
│   ├── types/
│   │   ├── auth.ts                      ← Auth TypeScript interfaces
│   │   └── datasource.ts                ← Data source interfaces
│   │
│   ├── constants/
│   │   └── dbEngines.ts                 ← DB engine config list
│   │
│   ├── services/
│   │   └── authApi.ts                   ← Typed fetch wrappers for /api/auth/*
│   │
│   ├── hooks/
│   │   └── useAuth.tsx                  ← AuthContext + useAuth hook
│   │
│   ├── components/
│   │   ├── Navbar/                      ← Top nav (shows user info + logout)
│   │   ├── Sidebar/                     ← Left sidebar navigation
│   │   ├── DbCard/                      ← DB engine selection card
│   │   ├── ConnectionPanel/             ← Slide-in config drawer
│   │   └── ConnectedList/              ← Active connections list
│   │
│   └── pages/
│       ├── LoginPage/                   ← Đăng nhập (link tới RegisterPage)
│       ├── RegisterPage/                ← Đăng ký tài khoản mới ⭐
│       └── DataSourcesPage/             ← Data Source management page
│
├── package.json
├── vite.config.ts
└── tsconfig.json
```

**Biến môi trường:**
```env
# .env.local (local dev)
VITE_API_URL=http://localhost:8000

# Production (Docker): VITE_API_URL="" — Nginx proxy /api/* tự động
```

---

## 3. Design System (CSS Tokens)

Tất cả màu sắc và giá trị tái sử dụng được khai báo tập trung tại `src/index.css`:

```css
:root {
  --bg-base:    #0F172A;   /* Nền chính (navy đậm) */
  --bg-card:    #1E293B;   /* Nền card / panel */
  --bg-panel:   #161E2E;   /* Nền slide-in panel */
  --bg-input:   #0F172A;   /* Nền input field */
  --border:     #334155;   /* Viền mặc định */
  --purple:     #7C3AED;   /* Màu accent chính */
  --purple-lt:  #A855F7;   /* Màu accent sáng (hover, gradient) */
  --green:      #10B981;   /* Trạng thái success / connected */
  --red:        #EF4444;   /* Trạng thái error / danger */
  --text:       #F1F5F9;   /* Text chính */
  --text-muted: #94A3B8;   /* Text phụ / placeholder */
  --radius:     12px;       /* Border radius mặc định */
}
```

---

## 4. Kiến trúc Component

### 4.1. App Shell (`App.tsx`)

Bọc toàn bộ app trong `<AuthProvider>` và `<AuthGate>`. `AuthGate` quản lý `authView: 'login' | 'register'`:

```
App
└── AuthProvider          ← cung cấp AuthContext cho toàn app
    └── AuthGate          ← spinner → (LoginPage | RegisterPage) → MainLayout
        └── MainLayout
            ├── Navbar    ← nhận activePage + hiện user info
            ├── Sidebar   ← nhận activePage
            └── <main>
                └── {PAGE_MAP[activePage]}
```

> Khi cần routing thực sự, thay `PAGE_MAP` bằng **React Router v6** hoặc **TanStack Router**.

---

### 4.2. Navbar

**File:** `src/components/Navbar/`

Thanh điều hướng cố định. Dùng `useAuth()` để lấy `user` và `logout`. Hiển thị avatar với initials của username, tên + role, và nút logout (icon đỏ khi hover).

**Props:**
```ts
interface NavbarProps {
  activePage: string;
  onPageChange: (page: string) => void;
}
```

---

### 4.3. Sidebar

**File:** `src/components/Sidebar/`

Sidebar trái hiển thị menu điều hướng chia 2 nhóm: **Menu** (chức năng chính) và **Hệ thống** (account, settings). Dùng icon từ `lucide-react`.

**Props:**
```ts
interface SidebarProps {
  activePage: string;
  onPageChange: (page: string) => void;
}
```

---

### 4.4. DbCard

**File:** `src/components/DbCard/`

Card hiển thị từng loại database engine (PostgreSQL, MySQL, BigQuery...). Khi click, card highlight và mở `ConnectionPanel`.

**Props:**
```ts
interface DbCardProps {
  engine: DbEngineInfo;
  selected: boolean;
  onClick: () => void;
}
```

---

### 4.5. ConnectionPanel ⭐

**File:** `src/components/ConnectionPanel/`

Slide-in drawer từ phải màn hình. Đây là component phức tạp nhất, chứa form cấu hình kết nối và luồng test connection.

**Props:**
```ts
interface ConnectionPanelProps {
  open: boolean;
  selectedEngine: DbEngine | null;
  onClose: () => void;
  onSave: (config: ConnectionConfig) => void;
}
```

**Luồng xử lý `Test Connection`:**
```
User bấm "Test Connection"
    ↓
[Frontend] validate form (host, db, user, pass không rỗng)
    ↓
[Frontend] gọi apiTestConnection(config)     ← hiện tại: mock
    ↓ (thay bằng:)
[Backend] POST /api/connections/test
  - Nhận: { engine, host, port, database, username, password, ssl }
  - Thực hiện: kết nối thật tới DB đích
  - Trả về: { success: true, latency: 42 } | { success: false, error: "..." }
    ↓
[Frontend] hiển thị kết quả (xanh / đỏ)
[Frontend] nếu success → enable nút "Lưu kết nối"
```

> **TODO Backend Integration:** Sửa hàm `apiTestConnection()` trong `ConnectionPanel.tsx`:
> ```ts
> const res = await fetch('/api/connections/test', {
>   method: 'POST',
>   headers: { 'Content-Type': 'application/json' },
>   body: JSON.stringify(config),
> });
> return res.json();
> ```

**Lưu Connection (`POST /api/connections`):**
- Backend nhận config, **mã hóa password** (Fernet / AWS KMS) trước khi lưu DB
- Không bao giờ lưu plain-text credentials
- Kết nối luôn được cấu hình **Read-Only** đối với database đích

---

### 4.6. ConnectedList

**File:** `src/components/ConnectedList/`

Danh sách các kết nối đang hoạt động. Mỗi item có status indicator (pulse animation khi connected), và 3 action: **Chỉnh sửa**, **Sync schema**, **Xóa**.

**Props:**
```ts
interface ConnectedListProps {
  connections: SavedConnection[];
  onDelete: (id: string) => void;
  onSync: (id: string) => void;
  onEdit: (id: string) => void;
}
```

---

### 4.7. DataSourcesPage

**File:** `src/pages/DataSourcesPage/`

Page chính quản lý toàn bộ state của màn hình:
- `connections: SavedConnection[]` — danh sách kết nối (seed + mới tạo)
- `selectedEngine: DbEngine | null` — engine đang được chọn để config
- `panelOpen: boolean` — trạng thái mở/đóng ConnectionPanel

---

### 4.8. LoginPage

**File:** `src/pages/LoginPage/`

Màn hình đăng nhập với dark-theme card, background blob decorations, và show/hide password toggle.

- Nhận prop `onGoToRegister: () => void` — link "Đăng ký ngay" cuối form
- Gọi `useAuth().login()` khi submit
- Loading state + hiển thị error message từ backend

---

### 4.9. RegisterPage ⭐ Mới

**File:** `src/pages/RegisterPage/`

Màn hình đăng ký. Reuse CSS của LoginPage.

- Fields: **username**, **email**, **password**, **confirm password**
- Client validation: không rỗng, password ≥ 6 ký tự, confirm khớp
- Gọi `authApi.register()` → `POST /api/auth/register`
- Thành công → success screen với `CheckCircle2` icon + link đăng nhập
- Nhận prop `onGoToLogin: () => void`

---

### 4.10. AuthGate (thay thế ProtectedRoute)

Component nội bộ trong `App.tsx`. Quản lý cả luồng login lẫn register:
- `isLoading = true` → spinner (`.loadingScreen` / `.loadingSpinner`)
- `isAuthenticated = false` → `authView === 'login'` → `<LoginPage />` | `'register'` → `<RegisterPage />`
- `isAuthenticated = true` → render `children`

---

## 5. Auth Layer

### 5.1. `useAuth` hook / `AuthContext`

**File:** `src/hooks/useAuth.tsx`  
**Dependencies:** `jwt-decode` (decode JWT để đọc `exp`)

```ts
interface AuthContextValue {
  user: AuthUser | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login(username, password): Promise<void>;
  logout(): Promise<void>;
  getValidToken(): Promise<string>;  // auto-refresh khi hết hạn
}
```

**Token storage strategy:**
| Token | Nơi lưu | Lý do |
|---|---|---|
| `access_token` | React state (memory) | Không expose ra `localStorage` |
| `refresh_token` | `localStorage` key `da_refresh_token` | Persist qua page refresh |

**Session restore on mount:**
1. Đọc `refresh_token` từ `localStorage`
2. Gọi `POST /api/auth/refresh` → lấy `access_token` mới
3. Gọi `GET /api/auth/me` → lấy user info
4. Đặt timer `scheduleRefresh()` cho lần refresh tiếp theo
5. Set `isLoading = false`

**Proactive silent refresh (`scheduleRefresh`):**
- Sau mỗi lần nhận token mới, tính toán `delay = exp - 60s - now`
- Đặt `setTimeout` để gọi `/api/auth/refresh` trước khi token hết hạn 60 giây
- Nếu refresh thành công → set token mới + đặt lại timer
- Nếu refresh thất bại (refresh token hết hạn) → tự động logout
- Timer được cancel khi logout hoặc component unmount

**`getValidToken()` — dùng khi gọi API:**
```ts
const token = await getValidToken();
// Tự động refresh nếu token còn < 60s trước khi hết hạn
fetch('/api/...', { headers: { Authorization: `Bearer ${token}` } });
```

**Timeline ví dụ (access token TTL = 15 phút):**
```
00:00  Login → nhận token, đặt timer T1 = 14:00
14:00  T1 fires → gọi /refresh → nhận token mới, đặt timer T2 = 14:00
28:00  T2 fires → ...
→ User có thể dùng app vô thời hạn miễn refresh token còn hạn (7 ngày)
```


### 5.2. `authApi` service

**File:** `src/services/authApi.ts`

Typed fetch wrappers cho auth endpoints. `BASE_URL` mặc định `""` để nginx proxy xử lý trong production, override qua `VITE_API_URL` khi dev local.

```ts
authApi.register(credentials)        // POST /api/auth/register  ⭐ Mới
authApi.login(credentials)           // POST /api/auth/login
authApi.refresh(refreshToken)        // POST /api/auth/refresh
authApi.me(accessToken)              // GET  /api/auth/me
authApi.logout(refreshToken)         // POST /api/auth/logout
```

---

## 6. TypeScript Types

**File:** `src/types/auth.ts`
```ts
interface LoginCredentials    { username: string; password: string; }
interface RegisterCredentials { username: string; email: string; password: string; }  // ⭐ Mới
interface TokenResponse       { access_token: string; refresh_token: string; token_type: string; expires_in: number; }
interface AuthUser            { id: string; username: string; email: string; role: string; }
```

**File:** `src/types/datasource.ts`
```ts
type DbEngine = 'postgres' | 'mysql' | 'bigquery' | 'sqlserver' | 'snowflake' | 'clickhouse';

interface ConnectionConfig {
  name: string; engine: DbEngine; host: string; port: number;
  database: string; schema: string; username: string; password: string; ssl: boolean;
}

interface SavedConnection {
  id: string; name: string; engine: DbEngine;
  host: string; port: number; database: string; schema: string;
  username: string; status: 'connected' | 'disconnected' | 'error'; createdAt: string;
}
```

---

## 7. API Contract (Frontend ↔ Backend)

### Auth endpoints (✅ Đã triển khai)

| Method | Endpoint | Auth | Mô tả |
|---|---|---|---|
| `POST` | `/api/auth/register` | ❌ | Đăng ký tài khoản mới ⭐ |
| `POST` | `/api/auth/login` | ❌ | Đăng nhập, nhận token |
| `POST` | `/api/auth/refresh` | ❌ | Đổi refresh token |
| `POST` | `/api/auth/logout` | ❌ | Blacklist refresh token |
| `GET` | `/api/auth/me` | ✅ Bearer | Lấy thông tin user |

### Data source endpoints (🚧 Chưa có)

| Method | Endpoint | Mô tả |
|---|---|---|
| `POST` | `/api/connections/test` | Test kết nối (không lưu) |
| `GET` | `/api/connections` | Danh sách kết nối đã lưu |
| `POST` | `/api/connections` | Lưu kết nối mới (credentials encrypted) |
| `PUT` | `/api/connections/{id}` | Cập nhật kết nối |
| `DELETE` | `/api/connections/{id}` | Xóa kết nối |
| `POST` | `/api/connections/{id}/sync` | Sync schema vào Semantic Layer |

> **Bảo mật:** Tất cả `/api/connections/*` đều yêu cầu `Authorization: Bearer <access_token>`. Password không được trả về trong response.

---

## 8. Các tính năng cần phát triển thêm

| Tính năng | Ưu tiên | Ghi chú |
|---|---|---|
| Tích hợp API thật — test + save connection | 🔴 Cao | Thay mock trong `ConnectionPanel.tsx`, thêm Bearer token |
| Load danh sách connection từ API khi mount | 🔴 Cao | `useEffect → GET /api/connections` với `getValidToken()` |
| Gắn `Authorization` header vào mọi API call | 🔴 Cao | Dùng `getValidToken()` từ `useAuth`, auto-retry 401 |
| Edit mode cho connection đã lưu | 🟡 Trung | Mở ConnectionPanel với data pre-filled |
| Sync schema action | 🟡 Trung | `POST /api/connections/{id}/sync` |
| React Router / routing thực sự | 🟢 Thấp | Khi có nhiều page hơn |
