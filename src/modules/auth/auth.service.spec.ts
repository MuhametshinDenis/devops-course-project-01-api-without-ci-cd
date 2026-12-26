import type { PasswordHasher } from "@nestjs/authentication"
import { ConflictException, UnauthorizedException } from "@nestjs/common"
import type { SessionsService } from "../sessions/sessions.service.js"
import type { UsersService } from "../users/users.service.js"
import { AuthService } from "./auth.service.js"

const user = {
  id: "user-1",
  email: "user@example.com",
  role: "CUSTOMER",
} as const
const password = "test-password"
const passwordHash = "stored-hash"

function setup() {
  const users = {
    createAccount: vi.fn<UsersService["createAccount"]>(),
    findCredentials: vi.fn<UsersService["findCredentials"]>(),
  }
  const passwords = {
    hash: vi.fn<PasswordHasher["hash"]>().mockResolvedValue(passwordHash),
    verify: vi.fn<PasswordHasher["verify"]>(),
  }
  const sessions = { start: vi.fn<SessionsService["start"]>() }
  const auth = new AuthService(
    users as unknown as UsersService,
    passwords as unknown as PasswordHasher,
    sessions as unknown as SessionsService
  )
  return { auth, users, passwords, sessions }
}

describe("AuthService", () => {
  it("stores the password hash and starts a session for the new user", async () => {
    const { auth, users, passwords, sessions } = setup()
    users.createAccount.mockResolvedValue(user)

    await expect(auth.signUp(user.email, password)).resolves.toEqual(user)
    expect(passwords.hash).toHaveBeenCalledWith(password)
    expect(users.createAccount).toHaveBeenCalledWith(user.email, passwordHash)
    expect(sessions.start).toHaveBeenCalledWith(user.id, "password")
  })

  it("rejects a duplicate email without starting a session", async () => {
    const { auth, users, sessions } = setup()
    users.createAccount.mockResolvedValue(null)

    await expect(auth.signUp(user.email, password)).rejects.toThrow(
      ConflictException
    )
    expect(sessions.start).not.toHaveBeenCalled()
  })

  it("verifies the stored hash and returns the user without credentials", async () => {
    const { auth, users, passwords, sessions } = setup()
    users.findCredentials.mockResolvedValue({ user, passwordHash })
    passwords.verify.mockResolvedValue(true)

    await expect(auth.signIn(user.email, password)).resolves.toEqual(user)
    expect(users.findCredentials).toHaveBeenCalledWith(user.email)
    expect(passwords.verify).toHaveBeenCalledWith(password, passwordHash)
    expect(sessions.start).toHaveBeenCalledWith(user.id, "password")
  })

  it.each([
    { reason: "unknown email", account: null },
    { reason: "wrong password", account: { user, passwordHash } },
  ])(
    "rejects $reason with the same error and no session",
    async ({ account }) => {
      const { auth, users, passwords, sessions } = setup()
      users.findCredentials.mockResolvedValue(account)
      passwords.verify.mockResolvedValue(false)

      await expect(auth.signIn(user.email, password)).rejects.toThrow(
        new UnauthorizedException("Invalid email or password")
      )
      expect(passwords.verify).toHaveBeenCalledWith(
        password,
        account?.passwordHash
      )
      expect(sessions.start).not.toHaveBeenCalled()
    }
  )
})
