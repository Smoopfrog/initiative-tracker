export interface Session {
  token: string;
  user: { id: string; username: string };
}
