declare global {
  namespace Express {
    interface Locals {
      // Set by the request-context middleware, which runs first.
      requestId: string;
    }
  }
}

export {};
