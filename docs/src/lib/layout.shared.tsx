import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared';
import { appNames, gitConfig } from './shared';
import { ArrowUpRight } from 'lucide-react';
import { i18n } from './i18n';
import { uiTranslations } from 'fumadocs-ui/i18n';

const githubUrl = `https://github.com/${gitConfig.user}/${gitConfig.repo}`;
const qqUrl = 'https://qm.qq.com/q/DFnKzZ807u';

export const translations = i18n.translations().extend(uiTranslations()).add('ui', {
  en: {
    displayName: 'English',
  },
});

export function baseOptions(locale: string): BaseLayoutProps {
  const appName = appNames[locale as keyof typeof appNames];

  return {
    nav: {
      title: (
        <span className="inline-flex items-center gap-2 font-semibold">
          <img src="/logo.svg" alt={appName} className="h-6 w-6" />
          <span>{appName}</span>
        </span>
      ),
    },
    links: [
      {
        text: 'Documentation',
        url: '/docs/overview/quick-start',
        on: 'nav',
      },
      {
        text: (
          <span className="inline-flex items-center gap-1.5">
            <span>Live Demo</span>
            <ArrowUpRight className="size-4" />
          </span>
        ),
        url: 'http://localhost:3333/',
        external: true,
        on: 'nav',
      },
      {
        type: 'icon',
        text: 'GitHub',
        label: 'GitHub',
        url: githubUrl,
        external: true,
        on: 'menu',
        icon: <img src="/github.svg" alt="" className="size-4" />,
      },
      {
        type: 'icon',
        text: 'QQ',
        label: 'QQ',
        url: qqUrl,
        external: true,
        on: 'menu',
        icon: <span className="text-xs font-semibold">Q</span>,
      },
    ],
  };
}
