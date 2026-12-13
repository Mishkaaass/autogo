import { ArgumentsHost, Catch, ExceptionFilter, HttpException } from '@nestjs/common';
import type { Response } from 'express';
// Never serialize an unexpected error, SQL detail, stack, headers, URL or payload.
export function safeHttpError(error: unknown): {status: number; message: string} {
  if (!(error instanceof HttpException)) return {status:500,message:'Internal server error'};
  const status=error.getStatus();
  if (!Number.isInteger(status)||status<400||status>599) return {status:500,message:'Internal server error'};
  if (status>=500) return {status,message:status===503?'Service temporarily unavailable':'Internal server error'};
  const body=error.getResponse();
  const message=typeof body==='string'?body:typeof body==='object'&&body!==null&&'message' in body?body.message:undefined;
  // Controllers use fixed validation messages. Framework-generated 404s can include the request path.
  if(status===404) return {status,message:'Resource not found'};
  return {status,message:typeof message==='string'&&message.length<=256?message:'Request rejected'};
}
@Catch()
export class SafeHttpExceptionFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const response=host.switchToHttp().getResponse<Response>();
    const result=safeHttpError(error);
    // Metrics/telemetry already record status and server-generated request ID.
    if(response.headersSent){if(!response.writableEnded)response.end();return;}
    response.status(result.status).json({statusCode:result.status,message:result.message});
  }
}
