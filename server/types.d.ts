declare module './apiMiddleware.js' {
  import type { Request, Response, NextFunction } from 'express';
  export function databaseMiddleware(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> | void;
}

declare module './db.js' {
  export function initDb(): void;
  export const db: {
    prepare: (sql: string) => { get: (...args: unknown[]) => unknown };
  };
}
