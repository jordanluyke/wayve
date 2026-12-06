import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import { toneShareUrl } from '@/app/lib/query';
import { formatElapsed } from '@/app/lib/time';
import { ToneSession } from '@/app/core/tone-session';
import { ToneRow } from '@/app/shared/tone-row/tone-row';

@Component({
  selector: 'app-tones',
  imports: [ToneRow],
  templateUrl: './tones.html',
  styleUrl: './tones.scss',
})
export class Tones {
  protected readonly session = inject(ToneSession);
  protected readonly formatElapsed = formatElapsed;
  protected readonly note = signal('');
  protected readonly shareUrl = signal('');
  private readonly shareInput = viewChild<ElementRef<HTMLInputElement>>('shareInput');

  private readonly view = inject(DOCUMENT).defaultView;
  private copyTimer = 0;

  constructor() {
    const view = this.view;
    if (view) {
      this.session.attach(view);
      this.session.loadLink(view.location.search);
    }
    inject(DestroyRef).onDestroy(() => {
      view?.clearTimeout(this.copyTimer);
      this.session.stop();
      this.session.detach();
    });
  }

  protected play(): void {
    void this.session.play();
  }

  protected stop(): void {
    this.session.stop();
  }

  protected async copyLink(): Promise<void> {
    const view = this.view;
    if (!view || !this.session.canPlay()) return;
    const url = toneShareUrl(view.location.href, this.session.entries());
    let copied = false;
    try {
      await view.navigator.clipboard.writeText(url);
      copied = true;
    } catch {
      copied = copyWithSelection(view, url);
    }
    this.shareUrl.set(copied ? '' : url);
    this.note.set(copied ? 'Copied' : 'Select link');
    if (!copied) {
      view.setTimeout(() => this.shareInput()?.nativeElement.select(), 0);
    }
    view.clearTimeout(this.copyTimer);
    this.copyTimer = view.setTimeout(() => this.note.set(''), 2000);
  }

  protected selectShare(event: Event): void {
    (event.target as HTMLInputElement).select();
  }
}

function copyWithSelection(view: Window, url: string): boolean {
  const area = view.document.createElement('textarea');
  area.value = url;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.left = '-9999px';
  view.document.body.appendChild(area);
  area.select();
  let copied = false;
  try {
    copied = view.document.execCommand('copy');
  } catch {
    copied = false;
  }
  area.remove();
  return copied;
}
