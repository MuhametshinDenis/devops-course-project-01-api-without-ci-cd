import type { AuthenticationStorage } from "@nestjs/authentication"
import type { DatabaseService } from "../../infra/database/database.service.js"
import { PrismaSessionStore } from "./session.store.js"

const session = {
  id: "session-1",
  userId: "user-1",
  createdAt: new Date("2026-01-01T00:00:00Z"),
  expiresAt: new Date("2026-01-02T00:00:00Z"),
  lastActiveAt: new Date("2026-01-01T00:00:00Z"),
}

function setup() {
  const records = {
    findUnique: vi.fn(),
    create: vi.fn(),
    deleteMany: vi.fn(),
    updateMany: vi.fn(),
    findMany: vi.fn(),
  }
  const database = { session: records, $transaction: vi.fn() }
  const storage = { registerSource: vi.fn() }
  const store = new PrismaSessionStore(
    database as unknown as DatabaseService,
    storage as unknown as AuthenticationStorage
  )
  return { store, records, database }
}

describe("PrismaSessionStore", () => {
  it("returns undefined for a missing session", async () => {
    const { store, records } = setup()
    records.findUnique.mockResolvedValue(null)

    await expect(store.getSession(session.id)).resolves.toBeUndefined()
    expect(records.findUnique).toHaveBeenCalledWith({
      where: { id: session.id },
    })
  })

  it("creates the session and removes expired sessions in one transaction", async () => {
    const { store, records, database } = setup()
    const create = Promise.resolve(session)
    const cleanup = Promise.resolve({ count: 2 })
    records.create.mockReturnValue(create)
    records.deleteMany.mockReturnValue(cleanup)

    await store.createSession(session)
    expect(records.create).toHaveBeenCalledWith({ data: session })
    expect(records.deleteMany).toHaveBeenCalledWith({
      where: { expiresAt: { lte: session.createdAt } },
    })
    expect(database.$transaction).toHaveBeenCalledWith([create, cleanup])
  })

  it("updates activity only when the stored timestamp is older", async () => {
    const { store, records } = setup()
    const lastActiveAt = new Date("2026-01-01T01:00:00Z")

    await store.touchSession(session.id, lastActiveAt)
    expect(records.updateMany).toHaveBeenCalledWith({
      where: { id: session.id, lastActiveAt: { lt: lastActiveAt } },
      data: { lastActiveAt },
    })
  })

  it.each([
    { count: 1, deleted: true },
    { count: 0, deleted: false },
  ])(
    "reports deleted=$deleted when $count sessions were removed",
    async ({ count, deleted }) => {
      const { store, records } = setup()
      records.deleteMany.mockResolvedValue({ count })

      await expect(store.deleteSession(session.id)).resolves.toBe(deleted)
      expect(records.deleteMany).toHaveBeenCalledWith({
        where: { id: session.id },
      })
    }
  )

  it("limits listing and revocation to the requested user", async () => {
    const { store, records } = setup()
    records.findMany.mockResolvedValue([session])
    const filter = { where: { userId: session.userId } }

    await expect(store.listUserSessions(session.userId)).resolves.toEqual([
      session,
    ])
    await store.deleteUserSessions(session.userId)
    expect(records.findMany).toHaveBeenCalledWith(filter)
    expect(records.deleteMany).toHaveBeenCalledWith(filter)
  })
})
