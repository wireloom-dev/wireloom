import { Component } from '@angular/core';
import { weaveWord } from '../home/cloth';

const WORD = weaveWord('WIRELOOM', '#ffc45e', '#7d1f45');

/** The end of every page: the name, woven, and where the project comes from. */
@Component({
  selector: 'app-site-footer',
  template: `
    <footer>
      <div class="selvedge" role="img" aria-label="Wireloom" [style.background-image]="word.image"></div>
      <div class="notes">
        <p>
          Wireloom is an independent, MIT licensed project. It is not affiliated with the Angular team or with Stardock's
          Wireloom. <a href="https://github.com/wireloom-dev/wireloom/blob/main/NOTICE">Licence notices</a>
        </p>
        <nav aria-label="More">
          <a href="guides/getting-started">Getting started</a>
          <a href="guides/from-react-flow">Coming from React Flow</a>
          <a href="guides/plugins-writing-a-plugin">Write a plugin</a>
          <a href="guides/whats-new">What is new</a>
          <a href="guides/versioning">Versions</a>
          <a href="https://github.com/wireloom-dev/wireloom">Source on GitHub</a>
        </nav>
      </div>
    </footer>
  `,
})
export class SiteFooter {
  protected readonly word = WORD;
}
