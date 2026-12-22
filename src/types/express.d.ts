import "express-serve-static-core";

// Tells TypeScript that requireAuth adds the logged-in owner's id to the request.
declare module "express-serve-static-core" {
  interface Request {
    ownerId?: string;
  }
}
