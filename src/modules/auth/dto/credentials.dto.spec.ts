import "reflect-metadata"
import { BadRequestException, ValidationPipe } from "@nestjs/common"
import { SignInDto, SignUpDto } from "./credentials.dto.js"

describe("Credentials DTOs", () => {
  const pipe = new ValidationPipe({ transform: true, whitelist: true })

  it("normalizes the email, preserves password spaces and strips extra fields", async () => {
    const password = " test-password "
    const result = await pipe.transform(
      { email: "  User@Example.com ", password, role: "ADMIN" },
      { type: "body", metatype: SignUpDto }
    )

    expect(result).toBeInstanceOf(SignUpDto)
    expect(result).toEqual({ email: "user@example.com", password })
  })

  it("accepts a short existing password only for sign-in", async () => {
    const input = { email: "user@example.com", password: "short" }
    await expect(
      pipe.transform(input, { type: "body", metatype: SignInDto })
    ).resolves.toEqual(input)
    await expect(
      pipe.transform(input, { type: "body", metatype: SignUpDto })
    ).rejects.toThrow(BadRequestException)
  })

  it.each([
    { email: "invalid", password: "password" },
    { email: "user@example.com", password: "" },
    { email: "user@example.com", password: "a".repeat(129) },
  ])("rejects invalid sign-in credentials %#", async (input) => {
    await expect(
      pipe.transform(input, { type: "body", metatype: SignInDto })
    ).rejects.toThrow(BadRequestException)
  })
})
