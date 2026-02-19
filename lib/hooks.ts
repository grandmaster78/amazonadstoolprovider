// URL state management hooks
// Requirements: 3.11, 7.1, 7.2, 7.3, 7.4, 7.5

"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import type { AdsAccount } from "@/types";

const ACCOUNT_PARAMS = ["account", "name", "marketplace", "type", "currency"] as const;

export interface AccountUrlState {
  selectedAccount: AdsAccount | null;
  selectAccount: (account: AdsAccount) => void;
  clearAccount: () => void;
}

export function useAccountUrlState(): AccountUrlState {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [selectedAccount, setSelectedAccount] = useState<AdsAccount | null>(null);

  // Restore account from URL on mount and when search params change
  useEffect(() => {
    const accountId = searchParams.get("account");
    if (accountId) {
      try {
        const account: AdsAccount = {
          accountId,
          name: decodeURIComponent(searchParams.get("name") || ""),
          marketplace: searchParams.get("marketplace") || "",
          type: searchParams.get("type") || "",
          currency: searchParams.get("currency") || "",
        };
        setSelectedAccount(account);
      } catch {
        // Handle malformed percent-encoding safely
        setSelectedAccount(null);
      }
    } else {
      setSelectedAccount(null);
    }
  }, [searchParams]);

  const selectAccount = useCallback(
    (account: AdsAccount) => {
      setSelectedAccount(account);
      const params = new URLSearchParams(searchParams.toString());
      params.set("account", account.accountId);
      params.set("name", account.name);
      params.set("marketplace", account.marketplace);
      params.set("type", account.type);
      params.set("currency", account.currency);
      router.push(`${pathname}?${params.toString()}`);
    },
    [searchParams, router, pathname]
  );

  const clearAccount = useCallback(() => {
    setSelectedAccount(null);
    const params = new URLSearchParams(searchParams.toString());
    for (const key of ACCOUNT_PARAMS) {
      params.delete(key);
    }
    const qs = params.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  }, [searchParams, router, pathname]);

  return { selectedAccount, selectAccount, clearAccount };
}
