export function withoutNotificationCount(title: string): string {
  return title.replace(/^(?:\(\d+[+]?\)\s*)+/, '');
}

export class TitleController {
  private original: string | null = null;
  private applied: string | null = null;

  reconcile(document: Document): void {
    const title = document.title;
    const cleaned = withoutNotificationCount(title);
    if (title !== cleaned) {
      this.original = title;
      this.applied = cleaned;
      document.title = cleaned;
    } else if (title !== this.applied) {
      this.original = null;
      this.applied = null;
    }
  }

  clear(document: Document): void {
    if (this.original !== null && document.title === this.applied) {
      document.title = this.original;
    }
    this.original = this.applied = null;
  }
}
