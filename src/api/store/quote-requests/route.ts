import type { MedusaRequest, MedusaResponse } from "@medusajs/framework"
import { Modules, ContainerRegistrationKeys } from "@medusajs/framework/utils"
import type { IOrderModuleService, ICartModuleService } from "@medusajs/types"
import { createDraftOrderWorkflow } from "../../../workflows/create-draft-order"

// Import your custom workflow for creating draft orders

export async function POST(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  const { cart_id } = req.body as { cart_id: string }

  // Validate input
  if (!cart_id) {
    res.status(400).json({ message: "cart_id is required" })
    return
  }

  try {
    // Resolve the Query service to fetch data from modules
    const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)

    // Fetch the full cart data, including items, addresses, etc.
    const { data: [cart] } = await query.graph({
      entity: "cart",
      fields: [
        "id",
        "email",
        "currency_code",
        "region_id",
        "customer_id",
        "sales_channel_id",
        "items.*",
        "items.variant_id",
        "items.product_id",
        "shipping_address.*",
        "billing_address.*",
        "shipping_methods.*",
        "metadata", // Make sure to fetch metadata
      ],
      filters: { id: cart_id },
    })
    
    console.log("cart is", cart)

    // Handle missing cart
    if (!cart) {
      res.status(404).json({ message: `Cart with id ${cart_id} not found` })
      return
    }

    // 🧩 Run your custom draft order workflow
    const workflow = createDraftOrderWorkflow(req.scope)

    const cleanAddress = (address: any) => {
      if (!address) return null
      return {
        first_name: address.first_name,
        last_name: address.last_name,
        company: address.company,
        address_1: address.address_1,
        address_2: address.address_2,
        city: address.city,
        country_code: address.country_code,
        province: address.province,
        postal_code: address.postal_code,
        phone: address.phone,
      }
    }

    const { result } = await workflow.run({
      input: {
        region_id: cart.region_id,
        email: cart.email,
        customer_id: cart.customer_id,
        shipping_address: cleanAddress(cart.shipping_address),
        billing_address: cleanAddress(cart.billing_address),
        currency_code: cart.currency_code,
        items: cart.items.map((i: any) => ({
          title: i.title,
          quantity: i.quantity,
          unit_price: i.unit_price,
          variant_id: i.variant_id, // Pass variant_id for better line items
          thumbnail: i.thumbnail, // Pass thumbnail
        })),
        shipping_methods: cart.shipping_methods.map((s: any) => ({
          name: s.name || "Standard shipping",
          amount: s.amount || 0,
          data: s.data,
          option_id: s.shipping_option_id,
        })),
        sales_channel_id: cart.sales_channel_id,
      },
    })

    const draftOrder = result.draftOrder

    // Complete the cart
    const cartModuleService: ICartModuleService = req.scope.resolve(Modules.CART)
    await cartModuleService.updateCarts(cart_id, {
      completed_at: new Date(),
      metadata: {
        ...cart.metadata,
        draft_order_id: draftOrder.id,
      },
    })

    // Respond with the created draft order
    res.status(200).json({
      message: "Draft order created successfully",
      draft_order: draftOrder,
    })
  } catch (error) {
    console.error("Error creating draft order:", error)
    res.status(500).json({
      message: "An error occurred while creating the draft order",
      error: (error as Error).message,
    })
  }
}
