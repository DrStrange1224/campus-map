/** Ответ POST /realtime/ticket (201). */
export interface RealtimeTicketDto {
  ticket: string;
  expires_in: number;
  url: string;
}
