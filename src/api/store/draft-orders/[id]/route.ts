import type { MedusaRequest, MedusaResponse } from "@medusajs/framework"
import type { IOrderModuleService } from "@medusajs/types"

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const { id } = req.params

  try {
    const orderModuleService: IOrderModuleService = req.scope.resolve(
      "orderModuleService"
    )

    const draftOrder = await orderModuleService.retrieveDraftOrder(id, {
      relations: ["items"], 
    })

    // TODO: Add authentication to ensure the user can only see their own draft orders.
    // This would typically involve checking if the cart associated with the draft order
    // belongs to the currently logged-in customer.

    res.status(200).json({ draft_order: draftOrder })
  } catch (error) {
    console.warn(`Error retrieving draft order ${id}:`, error)
    res.status(404).json({ message: "Draft order not found" })
  }
}
