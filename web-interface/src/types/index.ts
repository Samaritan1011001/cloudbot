export interface User {
  id: string;
  email: string;
  username: string;
  full_name?: string;
  is_active: boolean;
  is_verified: boolean;
  is_superuser: boolean;
  roles: string[];
  permissions: string[];
}

export interface Session {
  id: string;
  user_id: string;
  title?: string;
  description?: string;
  status: string;
  context: Record<string, any>;
  created_at: string;
  updated_at: string;
  ended_at?: string;
  message_count: number;
}

export interface Message {
  id: string;
  session_id: string;
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  content_type: string;
  created_at: string;
  metadata?: Record<string, any>;
  tool_call_id?: string;
  tool_name?: string;
}

export interface Task {
  id: string;
  session_id?: string;
  parent_task_id?: string;
  title: string;
  description?: string;
  status: string;
  priority: number;
  progress: number;
  result?: Record<string, any>;
  error_message?: string;
  created_at: string;
  started_at?: string;
  completed_at?: string;
}

export interface Tool {
  id: string;
  name: string;
  display_name?: string;
  description?: string;
  category?: string;
  version: string;
  implementation_type: string;
  is_enabled: boolean;
  is_public: boolean;
}

export interface Execution {
  id: string;
  task_id?: string;
  tool_id?: string;
  user_id?: string;
  status: string;
  input_params: Record<string, any>;
  output_result?: Record<string, any>;
  error_message?: string;
  started_at?: string;
  completed_at?: string;
  execution_time_ms?: number;
  created_at: string;
}

export interface AuthState {
  user: User | null;
  token: string | null;
  refreshToken: string | null;
  isAuthenticated: boolean;
  loading: boolean;
  error: string | null;
}

export interface ChatState {
  sessions: Session[];
  currentSession: Session | null;
  messages: Message[];
  loading: boolean;
  error: string | null;
}
