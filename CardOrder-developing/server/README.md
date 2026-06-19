Ownership & user-scoped access

Summary

- Sales documents include a `createdBy` (ObjectId -> User) and timestamps.
- Sales and Graphics list/get endpoints now require authentication and will return only resources the requesting user is allowed to see:
  - `admin`: can access all
  - `graphic`: can access all sales and graphics (read-only view of all sales)
  - `sale`: can access resources where `createdBy === req.user.id`
  - `customer`: can access resources where `sale.mobile === req.user.mobile`

Notes

- Existing sales without `createdBy` will be treated as not accessible to non-admins unless the `mobile` matches a customer request.
- Frontend: listing endpoints for `/api/sales` and `/api/graphic` now require an authenticated user (cookie token). Update client to include authentication when calling these endpoints.

Next steps

- Add tests and optionally a migration script to set `createdBy` for legacy records if desired.
