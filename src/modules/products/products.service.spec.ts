import { NotFoundException } from "@nestjs/common"
import { Prisma } from "../../generated/prisma/client.js"
import type { ProductsRepository } from "./products.repository.js"
import { ProductsService } from "./products.service.js"

const data = { name: "Mug", description: "Ceramic mug", priceMinor: 1200 }
const product = { id: "product-1", ...data, imageUrl: null }

function setup() {
  const products = {
    list: vi.fn<ProductsRepository["list"]>(),
    findById: vi.fn<ProductsRepository["findById"]>(),
    create: vi.fn<ProductsRepository["create"]>(),
    update: vi.fn<ProductsRepository["update"]>(),
    delete: vi.fn<ProductsRepository["delete"]>(),
  }
  const service = new ProductsService(products as unknown as ProductsRepository)
  return { service, products }
}

describe("ProductsService", () => {
  it("returns the product list", async () => {
    const { service, products } = setup()
    products.list.mockResolvedValue([product])

    await expect(service.list()).resolves.toEqual([product])
  })

  it("creates a product with the supplied data", async () => {
    const { service, products } = setup()
    products.create.mockResolvedValue(product)

    await expect(service.create(data)).resolves.toEqual(product)
    expect(products.create).toHaveBeenCalledWith(data)
  })

  it("returns 404 for a missing product", async () => {
    const { service, products } = setup()
    products.findById.mockResolvedValue(null)

    await expect(service.get(product.id)).rejects.toThrow(NotFoundException)
  })

  it("reads the current product without writing on an empty update", async () => {
    const { service, products } = setup()
    products.findById.mockResolvedValue(product)

    await expect(service.update(product.id, {})).resolves.toEqual(product)
    expect(products.findById).toHaveBeenCalledWith(product.id)
    expect(products.update).not.toHaveBeenCalled()
  })

  it("updates only the supplied fields", async () => {
    const { service, products } = setup()
    const changes = { priceMinor: 0 }
    const updated = { ...product, ...changes }
    products.update.mockResolvedValue(updated)

    await expect(service.update(product.id, changes)).resolves.toEqual(updated)
    expect(products.update).toHaveBeenCalledWith(product.id, changes)
  })

  it("maps a missing record during update to 404", async () => {
    const { service, products } = setup()
    products.update.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Missing record", {
        code: "P2025",
        clientVersion: "test",
      })
    )

    await expect(service.update(product.id, data)).rejects.toThrow(
      NotFoundException
    )
  })

  it("propagates other update errors", async () => {
    const { service, products } = setup()
    const error = new Error("Database unavailable")
    products.update.mockRejectedValue(error)

    await expect(service.update(product.id, data)).rejects.toBe(error)
  })

  it("deletes an existing product", async () => {
    const { service, products } = setup()
    products.delete.mockResolvedValue({ count: 1 })

    await expect(service.delete(product.id)).resolves.toBeUndefined()
    expect(products.delete).toHaveBeenCalledWith(product.id)
  })

  it("returns 404 when no product was deleted", async () => {
    const { service, products } = setup()
    products.delete.mockResolvedValue({ count: 0 })

    await expect(service.delete(product.id)).rejects.toThrow(NotFoundException)
  })
})
