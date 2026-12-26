import type { SignInService } from "@nestjs/authentication"
import { SessionsService } from "./sessions.service.js"

describe("SessionsService", () => {
  it("starts a session with the supplied authentication method", async () => {
    const signIn = vi.fn<SignInService["signIn"]>()
    const sessions = new SessionsService({ signIn } as unknown as SignInService)

    await sessions.start("user-1", "password")
    expect(signIn).toHaveBeenCalledWith("user-1", { method: "password" })
  })

  it("ends the current session", async () => {
    const signOut = vi.fn<SignInService["signOut"]>()
    const sessions = new SessionsService({
      signOut,
    } as unknown as SignInService)

    await sessions.endCurrent()
    expect(signOut).toHaveBeenCalledOnce()
  })
})
