import { MeController } from "./me.controller.js"

describe("MeController", () => {
  it("exposes only the public fields of the current user", () => {
    const profile = {
      id: "user-1",
      email: "user@example.com",
      role: "CUSTOMER",
    } as const
    const user = { ...profile, passwordHash: "stored-hash" }

    expect(new MeController().me(user)).toEqual(profile)
  })
})
