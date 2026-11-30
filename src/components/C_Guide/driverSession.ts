const activeTours = new WeakMap<Document, { stop: () => void }>()

/** Driver.js 同时只应持有一套文档遮罩、键盘和滚动状态。 */
export function claimDriverSession(document: Document, stop: () => void) {
  const owner = { stop }
  activeTours.get(document)?.stop()
  activeTours.set(document, owner)
  return () => {
    if (activeTours.get(document) === owner) activeTours.delete(document)
  }
}
