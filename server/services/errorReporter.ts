import { logStructured } from './logger.js';

export interface ErrorReportContext {
  route?: string;
  method?: string;
  statusCode?: number;
  requestId?: string;
}

export interface IErrorReporter {
  captureException(err: unknown, context?: ErrorReportContext): void;
  captureMessage(message: string, context?: ErrorReportContext): void;
}

export class ConsoleErrorReporter implements IErrorReporter {
  captureException(err: unknown, context?: ErrorReportContext): void {
    const msg = err instanceof Error ? err.message : String(err);
    logStructured('error', 'unhandled_exception', {
      message: msg,
      route: context?.route,
      method: context?.method,
      statusCode: context?.statusCode ?? 500,
    });
  }

  captureMessage(message: string, context?: ErrorReportContext): void {
    logStructured('warn', 'reported_message', {
      message,
      route: context?.route,
      method: context?.method,
      statusCode: context?.statusCode,
    });
  }
}

export class NullErrorReporter implements IErrorReporter {
  captureException(_err: unknown, _context?: ErrorReportContext): void {}
  captureMessage(_message: string, _context?: ErrorReportContext): void {}
}
