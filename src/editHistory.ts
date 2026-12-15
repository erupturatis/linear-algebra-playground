// Snapshots contain immutable values. All updates from one gesture share a checkpoint.
export class EditHistory<T> {
  private past: T[] = []
  private future: T[] = []
  private grouped = false

  begin() {
    this.grouped = false
  }

  record(current: T, continuous = false) {
    if (continuous && this.grouped) return
    this.grouped = continuous
    this.past.push(current)
    if (this.past.length > 100) this.past.shift()
    this.future.length = 0
  }

  step(current: T, redo: boolean) {
    this.begin()
    const to = redo ? this.future : this.past
    if (!to.length) return
    const from = redo ? this.past : this.future
    from.push(current)
    return to.pop()
  }
}
