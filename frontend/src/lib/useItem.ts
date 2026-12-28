import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import { itemApi } from './api'
import type { Item } from './api'

export function useItem(id: number) {
  const [item, setItem] = useState<Item | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'failed'>(Number.isInteger(id) ? 'loading' : 'missing')
  const load = useCallback(() => {
    return itemApi.get(id)
      .then((r) => { setItem(r.data); setState('ready') })
      .catch((e) => setState(axios.isAxiosError(e) && e.response?.status === 404 ? 'missing' : 'failed'))
  }, [id])
  useEffect(() => { if (Number.isInteger(id)) void load() }, [id, load])
  return { item, setItem, state, load }
}
