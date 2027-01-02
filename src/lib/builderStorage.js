import { pack } from './draftSync.js'

const database = 'hq-website-builder'
const store = 'drafts'

function openDrafts() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(database, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(store)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('Draft storage is blocked'))
  })
}

async function draftTransaction(mode, operation) {
  const db = await openDrafts()
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(store, mode)
      const request = operation(transaction.objectStore(store))
      transaction.oncomplete = () => resolve(request.result)
      transaction.onabort = () => reject(transaction.error)
      transaction.onerror = () => reject(transaction.error)
    })
  } finally {
    db.close()
  }
}

export const readBuilderDraft = () => draftTransaction('readonly', (drafts) => drafts.get('current'))
export const readBuilderDrafts = async () => {
  const items = await draftTransaction('readonly', (drafts) => drafts.getAll())
  return [...new Map(items.filter((item) => item?.id).map((item) => [item.id, item])).values()]
}
export const writeBuilderDraft = (draft) => draftTransaction('readwrite', (drafts) => {
  const copy = pack(draft)
  drafts.put(copy, `draft:${draft.id}`)
  return drafts.put(copy, 'current')
})

export const deleteBuilderDraft = (id) => draftTransaction('readwrite', (drafts) => {
  const current = drafts.get('current')
  current.onsuccess = () => { if (current.result?.id === id) drafts.delete('current') }
  return drafts.delete(`draft:${id}`)
})
