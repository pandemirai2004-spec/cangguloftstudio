import { api } from '../lib/api'
import { useFetch } from './useFetch'
import { SITE } from '../content/site'

/** Data properti Canggu Loft Studio (kamar, harga, foto, promo) dari API */
export function useProperty() {
  const res = useFetch((o) => api.property(SITE.propertySlug, o), [])
  return { ...res, p: res.data?.data || null }
}
