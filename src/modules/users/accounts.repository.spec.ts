import { Prisma } from "../../generated/prisma/client.js"
import type { DatabaseService } from "../../infra/database/database.service.js"
import { AccountsRepository } from "./accounts.repository.js"
import { UsersService } from "./users.service.js"

const user = {
  id: "user-1",
  email: "user@example.com",
  role: "CUSTOMER",
} as const
const passwordHash = "stored-hash"
const publicFields = { id: true, email: true, role: true }

function setup() {
  const records = {
    create: vi.fn(),
    findFirst: vi.fn(),
    findUnique: vi.fn(),
  }
  const transaction = { user: records, $executeRaw: vi.fn() }
  const database = {
    user: records,
    $transaction: vi.fn((run: (tx: typeof transaction) => Promise<unknown>) =>
      run(transaction)
    ),
  }
  const repository = new AccountsRepository(
    database as unknown as DatabaseService
  )
  return { users: new UsersService(repository), records, transaction }
}

describe("UsersService and AccountsRepository", () => {
  it("creates an account and selects only public fields", async () => {
    const { users, records } = setup()
    records.create.mockResolvedValue(user)

    await expect(
      users.createAccount(user.email, passwordHash)
    ).resolves.toEqual(user)
    expect(records.create).toHaveBeenCalledWith({
      data: { email: user.email, passwordHash },
      select: publicFields,
    })
  })

  it("returns null for a duplicate email", async () => {
    const { users, records } = setup()
    records.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Duplicate email", {
        code: "P2002",
        clientVersion: "test",
      })
    )

    await expect(
      users.createAccount(user.email, passwordHash)
    ).resolves.toBeNull()
  })

  it("propagates other account creation errors", async () => {
    const { users, records } = setup()
    const error = new Error("Database unavailable")
    records.create.mockRejectedValue(error)

    await expect(users.createAccount(user.email, passwordHash)).rejects.toBe(
      error
    )
  })

  it("keeps the password hash separate from the user profile", async () => {
    const { users, records } = setup()
    records.findUnique.mockResolvedValue({ ...user, passwordHash })

    await expect(users.findCredentials(user.email)).resolves.toEqual({
      user,
      passwordHash,
    })
    expect(records.findUnique).toHaveBeenCalledWith({
      where: { email: user.email },
      select: { ...publicFields, passwordHash: true },
    })
  })

  it("returns null for an unknown email", async () => {
    const { users, records } = setup()
    records.findUnique.mockResolvedValue(null)

    await expect(users.findCredentials(user.email)).resolves.toBeNull()
  })

  it("selects only public fields when looking up a user by ID", async () => {
    const { users, records } = setup()
    records.findUnique.mockResolvedValue(user)

    await expect(users.findById(user.id)).resolves.toEqual(user)
    expect(records.findUnique).toHaveBeenCalledWith({
      where: { id: user.id },
      select: publicFields,
    })
  })

  it("detects whether any account exists", async () => {
    const { users, records } = setup()
    records.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: user.id })

    await expect(users.hasAccounts()).resolves.toBe(false)
    await expect(users.hasAccounts()).resolves.toBe(true)
  })

  it("locks the users table before checking and creating the first admin", async () => {
    const { users, records, transaction } = setup()
    const admin = { ...user, role: "ADMIN" }
    records.findFirst.mockResolvedValue(null)
    records.create.mockResolvedValue(admin)

    await expect(
      users.createFirstAdmin(user.email, passwordHash)
    ).resolves.toEqual(admin)
    expect(transaction.$executeRaw).toHaveBeenCalledBefore(records.findFirst)
    expect(records.findFirst).toHaveBeenCalledBefore(records.create)
    expect(records.create).toHaveBeenCalledWith({
      data: { email: user.email, passwordHash, role: "ADMIN" },
      select: publicFields,
    })
  })

  it("skips admin creation when the locked table already contains a user", async () => {
    const { users, records } = setup()
    records.findFirst.mockResolvedValue({ id: user.id })

    await expect(
      users.createFirstAdmin(user.email, passwordHash)
    ).resolves.toBeNull()
    expect(records.create).not.toHaveBeenCalled()
  })
})
