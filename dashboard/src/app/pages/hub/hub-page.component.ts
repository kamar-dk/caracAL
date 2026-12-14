import { Component, inject } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';

@Component({
  selector: 'app-hub-page',
  template: `<iframe [src]="url" title="Hub"></iframe>`,
  styles: `
    iframe {
      width: 100%;
      height: calc(100vh - 80px);
      border: 0;
    }
  `,
})
export class HubPageComponent {
  readonly url = inject(DomSanitizer).bypassSecurityTrustResourceUrl('https://adventure.land/hub');
}
