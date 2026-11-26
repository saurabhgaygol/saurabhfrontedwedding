import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-progress-bar',
  templateUrl: './progress-bar.component.html',
  styleUrl: './progress-bar.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProgressBarComponent {
  readonly value = input(0);
  readonly tone = input<'gold' | 'ok' | 'danger'>('gold');
  readonly label = input('Progress');

  readonly clamped = computed(() => Math.max(0, Math.min(100, this.value())));
}
