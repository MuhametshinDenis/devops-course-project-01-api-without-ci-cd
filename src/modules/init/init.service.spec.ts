import type { PasswordHasher } from "@nestjs/authentication"
import { ConflictException } from "@nestjs/common"
import type { UsersService } from "../users/users.service.js"
import { InitService } from "./init.service.js"

const admin = {
  id: "admin-1",
  email: "admin@example.com",
  role: "ADMIN",
} as const
const password = "test-password"

function setup() {
  const users = {
    hasAccounts: vi.fn<UsersService["hasAccounts"]>().mockResolvedValue(false),
    createFirstAdmin: vi.fn<UsersService["createFirstAdmin"]>(),
  }
  const passwords = {
    hash: vi.fn<PasswordHasher["hash"]>().mockResolvedValue("hash"),
  }
  const init = new InitService(
    users as unknown as UsersService,
    passwords as unknown as PasswordHasher
  )
  return { init, users, passwords }
}

describe("InitService", () => {
  it("creates the first administrator with a hashed password", async () => {
    const { init, users, passwords } = setup()
    users.createFirstAdmin.mockResolvedValue(admin)

    await expect(init.initialize(admin.email, password)).resolves.toEqual(admin)
    expect(passwords.hash).toHaveBeenCalledWith(password)
    expect(users.createFirstAdmin).toHaveBeenCalledWith(admin.email, "hash")
  })

  it("stops before hashing if an account already exists", async () => {
    const { init, users, passwords } = setup()
    users.hasAccounts.mockResolvedValue(true)

    await expect(init.initialize(admin.email, password)).rejects.toThrow(
      ConflictException
    )
    expect(passwords.hash).not.toHaveBeenCalled()
    expect(users.createFirstAdmin).not.toHaveBeenCalled()
  })

  it("rejects initialization if another request created an account first", async () => {
    const { init, users } = setup()
    users.createFirstAdmin.mockResolvedValue(null)

    await expect(init.initialize(admin.email, password)).rejects.toThrow(
      ConflictException
    )
  })
})
