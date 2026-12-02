// Mata uang tampilan (perkiraan). Booking & pembayaran tetap Rupiah.
// Modul kecil tanpa import supaya bisa dipakai i18n & format tanpa saling bergantung.
export const CURRENCIES = ['IDR', 'USD', 'AUD', 'EUR']
let currency = 'IDR'
let ratesPer = {} // Rupiah per 1 unit, dari /api/rates

export const getCurrency = () => currency
export const setCurrencyState = (c) => { currency = CURRENCIES.includes(c) ? c : 'IDR' }
export const getRates = () => ratesPer
export const setRates = (per) => { ratesPer = per || {} }
