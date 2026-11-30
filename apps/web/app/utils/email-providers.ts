export interface WebmailProvider {
  name: string
  url: string
  icon: string
}

const PROVIDER_MAP: Record<string, WebmailProvider> = {
  'gmail.com': { name: 'Open Gmail', url: 'https://mail.google.com', icon: 'i-simple-icons-gmail' },
  'googlemail.com': { name: 'Open Gmail', url: 'https://mail.google.com', icon: 'i-simple-icons-gmail' },
  'outlook.com': { name: 'Open Outlook', url: 'https://outlook.live.com/mail/', icon: 'i-simple-icons-microsoftoutlook' },
  'hotmail.com': { name: 'Open Outlook', url: 'https://outlook.live.com/mail/', icon: 'i-simple-icons-microsoftoutlook' },
  'live.com': { name: 'Open Outlook', url: 'https://outlook.live.com/mail/', icon: 'i-simple-icons-microsoftoutlook' },
  'msn.com': { name: 'Open Outlook', url: 'https://outlook.live.com/mail/', icon: 'i-simple-icons-microsoftoutlook' },
  'proton.me': { name: 'Open Proton Mail', url: 'https://mail.proton.me', icon: 'i-simple-icons-protonmail' },
  'protonmail.com': { name: 'Open Proton Mail', url: 'https://mail.proton.me', icon: 'i-simple-icons-protonmail' },
  'pm.me': { name: 'Open Proton Mail', url: 'https://mail.proton.me', icon: 'i-simple-icons-protonmail' },
  'yahoo.com': { name: 'Open Yahoo Mail', url: 'https://mail.yahoo.com', icon: 'i-simple-icons-yahoo' },
  'ymail.com': { name: 'Open Yahoo Mail', url: 'https://mail.yahoo.com', icon: 'i-simple-icons-yahoo' },
  'icloud.com': { name: 'Open iCloud Mail', url: 'https://www.icloud.com/mail', icon: 'i-simple-icons-icloud' },
  'me.com': { name: 'Open iCloud Mail', url: 'https://www.icloud.com/mail', icon: 'i-simple-icons-icloud' },
  'mac.com': { name: 'Open iCloud Mail', url: 'https://www.icloud.com/mail', icon: 'i-simple-icons-icloud' },
  'zoho.com': { name: 'Open Zoho Mail', url: 'https://mail.zoho.com', icon: 'i-simple-icons-zoho' },
  'zohomail.com': { name: 'Open Zoho Mail', url: 'https://mail.zoho.com', icon: 'i-simple-icons-zoho' },
  'fastmail.com': { name: 'Open Fastmail', url: 'https://app.fastmail.com', icon: 'i-lucide-mail' },
  'aol.com': { name: 'Open AOL Mail', url: 'https://mail.aol.com', icon: 'i-lucide-mail' },
  'gmx.com': { name: 'Open GMX Mail', url: 'https://www.gmx.com', icon: 'i-lucide-mail' },
  'gmx.net': { name: 'Open GMX Mail', url: 'https://www.gmx.net', icon: 'i-lucide-mail' },
  'yandex.com': { name: 'Open Yandex Mail', url: 'https://mail.yandex.com', icon: 'i-lucide-mail' },
  'yandex.ru': { name: 'Open Yandex Mail', url: 'https://mail.yandex.ru', icon: 'i-lucide-mail' },
}

export function detectWebmailProvider(email: string): WebmailProvider | null {
  const domain = email.trim().toLowerCase().split('@')[1]
  if (!domain)
    return null
  return PROVIDER_MAP[domain] ?? null
}
