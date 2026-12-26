import type { AuthenticationRegistry } from "@nestjs/authentication"
import type { UsersService } from "../users/users.service.js"
import { SessionAuth } from "./session.provider.js"

describe("SessionAuth", () => {
  it("resolves the session owner and rejects a deleted user", async () => {
    const user = {
      id: "user-1",
      email: "user@example.com",
      role: "CUSTOMER",
    } as const
    const findById = vi
      .fn<UsersService["findById"]>()
      .mockResolvedValueOnce(user)
      .mockResolvedValueOnce(null)
    const registry = { registerProvider: vi.fn() }
    const provider = new SessionAuth(
      { findById } as unknown as UsersService,
      registry as unknown as AuthenticationRegistry
    )
    const session = {
      id: "session-1",
      userId: user.id,
      createdAt: new Date("2026-01-01T00:00:00Z"),
      expiresAt: new Date("2026-01-02T00:00:00Z"),
      lastActiveAt: new Date("2026-01-01T00:00:00Z"),
    }

    expect(registry.registerProvider).toHaveBeenCalledWith(provider)
    await expect(provider.validate(session)).resolves.toEqual(user)
    expect(findById).toHaveBeenCalledWith(user.id)
    await expect(provider.validate(session)).resolves.toBeNull()
  })
})
