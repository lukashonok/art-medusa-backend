import { Modules, OrderStatus } from "@medusajs/framework/utils"
import { createStep, createWorkflow, StepResponse, WorkflowResponse } from "@medusajs/framework/workflows-sdk"

// Define input type for clarity
type CreateDraftOrderInput = {
  region_id: string
  email: string
  customer_id: string
  shipping_address: any // Using any for simplicity, should be HttpTypes.StoreCartAddress
  billing_address: any // Using any for simplicity, should be HttpTypes.StoreCartAddress
  currency_code: string
  items: {
    title: string
    quantity: number
    unit_price: number
    variant_id?: string
    thumbnail?: string // Add thumbnail
  }[]
  shipping_methods: {
    name: string
    amount: number
    data?: any
    option_id?: string
  }[]
  sales_channel_id: string
}

const createDraftOrderStep = createStep(
  "create-draft-order",
  async (input: CreateDraftOrderInput, { container }) => {
    const orderModuleService = container.resolve(Modules.ORDER)

    const draftOrder = await orderModuleService.createOrders({
      region_id: input.region_id,
      email: input.email,
      customer_id: input.customer_id,
      shipping_address: input.shipping_address,
      billing_address: input.billing_address,
      currency_code: input.currency_code,
      items: input.items,
      shipping_methods: input.shipping_methods,
      sales_channel_id: input.sales_channel_id,
      status: OrderStatus.DRAFT,
      no_notification_order: true, // To prevent sending order confirmation emails
    })

    // Re-adding the updateOrders call as requested by the user
    const updatedDraftOrder = await orderModuleService.updateOrders([
      {
        id: draftOrder.id,
        status: OrderStatus.DRAFT,
        email: input.email,
        region_id: input.region_id,
        sales_channel_id: input.sales_channel_id,
        shipping_address: input.shipping_address,
        billing_address: input.billing_address,
        is_draft_order: true,
        metadata: { is_draft_order: true }
      },
    ])

    console.log("Created draft order:", updatedDraftOrder)

    return new StepResponse({ draftOrder: updatedDraftOrder[0] })
  },

  async (createdOrder, { container }) => {
    if (!createdOrder) return
    const orderId = createdOrder.draftOrder[0].id // Accessing the ID from the array
    if (!orderId) return

    const orderModuleService = container.resolve(Modules.ORDER)
    await orderModuleService.deleteOrders([orderId])
  }
)

export const createDraftOrderWorkflow = createWorkflow(
  "create-draft-order",
  (input: CreateDraftOrderInput) => {
    const { draftOrder } = createDraftOrderStep(input)
    return new WorkflowResponse({ draftOrder })
  }
)