import {
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  input,
  output,
  viewChild,
} from '@angular/core';
import { TIME_UNITS, isTimeUnit } from '@/app/lib/time';
import {
  OSCILLATOR_TYPES,
  clampField,
  delayError,
  durationError,
  frequencyError,
  isOscillatorType,
  panError,
  volumeError,
  type ToneEntry,
  type TonePatch,
} from '@/app/lib/tone';

@Component({
  selector: 'app-tone-row',
  templateUrl: './tone-row.html',
  styleUrl: './tone-row.scss',
})
export class ToneRow {
  readonly entry = input.required<ToneEntry>();
  readonly disabled = input(false);
  readonly patch = output<TonePatch>();
  readonly remove = output<void>();

  protected readonly oscillatorTypes = OSCILLATOR_TYPES;
  protected readonly timeUnits = TIME_UNITS;
  private readonly waveformSelect = viewChild<ElementRef<HTMLSelectElement>>('waveform');
  private readonly delayUnitSelect = viewChild<ElementRef<HTMLSelectElement>>('delayUnit');
  private readonly durationUnitSelect = viewChild<ElementRef<HTMLSelectElement>>('durationUnit');

  constructor() {
    // Native selects pick the first option when their value is applied before
    // the options exist. Sync after render so the shown unit matches the model.
    afterRenderEffect(() => {
      this.syncSelect(this.waveformSelect()?.nativeElement, this.entry().oscillationType);
      this.syncSelect(this.delayUnitSelect()?.nativeElement, this.entry().delayUnit);
      this.syncSelect(this.durationUnitSelect()?.nativeElement, this.entry().durationUnit);
    });
  }

  protected id(field: string): string {
    return `${field}-${this.entry().id}`;
  }

  protected readonly frequencyInvalid = computed(() => {
    const entry = this.entry();
    if (entry.temp && entry.frequency.trim() === '') return false;
    return frequencyError(entry) != null;
  });

  protected readonly delayInvalid = computed(() => delayError(this.entry()) != null);
  protected readonly durationInvalid = computed(() => durationError(this.entry()) != null);
  protected readonly volumeInvalid = computed(() => volumeError(this.entry()) != null);
  protected readonly panInvalid = computed(() => panError(this.entry()) != null);

  protected onFrequency(event: Event): void {
    this.patch.emit({ frequency: this.read(event) });
  }

  protected onType(event: Event): void {
    const value = this.read(event);
    if (isOscillatorType(value)) this.patch.emit({ oscillationType: value });
  }

  protected onDelay(event: Event): void {
    this.patch.emit({ delayAmount: this.read(event) });
  }

  protected onDelayUnit(event: Event): void {
    const value = this.read(event);
    if (isTimeUnit(value)) this.patch.emit({ delayUnit: value });
  }

  protected onDuration(event: Event): void {
    this.patch.emit({ durationAmount: this.read(event) });
  }

  protected onDurationUnit(event: Event): void {
    const value = this.read(event);
    if (isTimeUnit(value)) this.patch.emit({ durationUnit: value });
  }

  protected onVolume(event: Event): void {
    this.patch.emit({ volume: this.read(event) });
  }

  protected onVolumeBlur(event: Event): void {
    const raw = this.read(event);
    const next = clampField(raw, 0, 100, '100');
    if (next !== raw) this.patch.emit({ volume: next });
  }

  protected onPan(event: Event): void {
    this.patch.emit({ pan: this.read(event) });
  }

  protected onPanBlur(event: Event): void {
    const raw = this.read(event);
    const next = clampField(raw, -1, 1, '0');
    if (next !== raw) this.patch.emit({ pan: next });
  }

  private read(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  private syncSelect(select: HTMLSelectElement | undefined, value: string): void {
    if (select && select.value !== value) select.value = value;
  }
}
