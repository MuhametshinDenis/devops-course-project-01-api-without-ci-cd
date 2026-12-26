import type { ExecutionContext } from "@nestjs/common"
import { ProductAdminGuard } from "./product-admin.guard.js"

describe("ProductAdminGuard", () => {
  const guard = new ProductAdminGuard()

  it.each([
    { user: { role: "ADMIN" }, allowed: true },
    { user: { role: "CUSTOMER" }, allowed: false },
    { user: undefined, allowed: false },
  ])("returns $allowed for user $user", ({ user, allowed }) => {
    const context = {
      switchToHttp: () => ({ getRequest: () => ({ user }) }),
    }

    expect(guard.canActivate(context as ExecutionContext)).toBe(allowed)
  })
})
