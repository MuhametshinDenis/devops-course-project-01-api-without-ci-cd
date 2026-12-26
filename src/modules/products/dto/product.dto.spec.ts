import "reflect-metadata"
import { BadRequestException, ValidationPipe } from "@nestjs/common"
import { CreateProductDto, UpdateProductDto } from "./product.dto.js"

describe("Product DTOs", () => {
  const pipe = new ValidationPipe({ transform: true, whitelist: true })
  const create = { type: "body", metatype: CreateProductDto } as const
  const update = { type: "body", metatype: UpdateProductDto } as const

  it("trims text, accepts a zero price and removes extra fields", async () => {
    const result = await pipe.transform(
      { name: " Mug ", description: " Ceramic ", priceMinor: 0, id: "ignored" },
      create
    )

    expect(result).toEqual({
      name: "Mug",
      description: "Ceramic",
      priceMinor: 0,
    })
  })

  it("requires all mandatory fields on creation", async () => {
    await expect(pipe.transform({ name: "Mug" }, create)).rejects.toThrow(
      BadRequestException
    )
  })

  it("allows an empty update and clearing the image", async () => {
    await expect(pipe.transform({}, update)).resolves.toEqual({})
    await expect(pipe.transform({ imageUrl: null }, update)).resolves.toEqual({
      imageUrl: null,
    })
  })

  it.each([
    { name: "   " },
    { description: null },
    { priceMinor: -1 },
    { priceMinor: 1.5 },
    { priceMinor: 2147483648 },
    { priceMinor: "100" },
    { imageUrl: "ftp://example.com/image.jpg" },
  ])("rejects an invalid update %#", async (input) => {
    await expect(pipe.transform(input, update)).rejects.toThrow(
      BadRequestException
    )
  })
})
