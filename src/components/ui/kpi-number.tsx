"use client";

import * as React from "react";
import NumberFlow from "@number-flow/react";

interface KpiNumberProps {
  value: number;
  className?: string;
}

export function KpiNumber({ value, className }: KpiNumberProps) {
  const [isMounted, setIsMounted] = React.useState(false);

  React.useEffect(() => setIsMounted(true), []);

  if (!isMounted) {
    return <span className={className}>{value}</span>;
  }

  return <NumberFlow value={value} respectMotionPreference className={className} />;
}
