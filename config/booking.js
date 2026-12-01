export function quotedBookingFields(quote, minutes = quote?.totalCookTime) {
  if (quote?.totalPrice == null || minutes == null || !Number.isFinite(Number(quote.totalPrice)) || !Number.isFinite(Number(minutes))) {
    throw new Error("Chưa có báo giá hợp lệ. Vui lòng tính giá lại.");
  }
  return {
    totalPrice: quote.totalPrice,
    chefCookingFee: quote.chefCookingFee,
    priceOfDishes: quote.priceOfDishes,
    arrivalFee: quote.arrivalFee,
    timeBeginCook: quote.timeBeginCook,
    timeBeginTravel: quote.timeBeginTravel,
    platformFee: quote.platformFee,
    totalChefFeePrice: quote.totalChefFeePrice,
    discountAmout: quote.discountAmout,
    totalCookTime: minutes,
  };
}

export async function depositBooking(client, bookingId) {
  const { data } = await client.post("/bookings/" + bookingId + "/deposit");
  if (data?.success !== true) {
    const error = new Error(data?.message || "Không thể đặt cọc.");
    error.booking = data?.data;
    throw error;
  }
  return data.data;
}
