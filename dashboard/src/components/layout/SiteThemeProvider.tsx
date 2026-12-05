'use client';

import { useEffect } from 'react';
import {
  loadSiteConfig,
  loadSiteConfigRemote,
  SITE_CONFIG_UPDATED_EVENT,
  type SiteConfig,
} from '@/lib/siteConfig';
import { applySiteDesignToDom } from '@/lib/themeRuntime';

export function SiteThemeProvider() {
  useEffect(() => {
    let current = loadSiteConfig();
    applySiteDesignToDom(current);

    void loadSiteConfigRemote().then((remote) => {
      current = remote;
      applySiteDesignToDom(current);
    });

    const onUpdated = (e: Event) => {
      const custom = e as CustomEvent<SiteConfig>;
      current = custom.detail ?? loadSiteConfig();
      applySiteDesignToDom(current);
    };

    // Dark/Light class değişikliklerini de yakala
    const observer = new MutationObserver(() => {
      applySiteDesignToDom(current);
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    window.addEventListener(SITE_CONFIG_UPDATED_EVENT, onUpdated);
    return () => {
      window.removeEventListener(SITE_CONFIG_UPDATED_EVENT, onUpdated);
      observer.disconnect();
    };
  }, []);

  return null;
}
