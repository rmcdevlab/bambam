"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError } from "@/lib/http";
import { getBookingContact } from "./api";
import type { BookingContact } from "./types";

type ContactState =
  | { status: "loading"; data: null }
  | { status: "ready"; data: BookingContact }
  | { status: "error" | "forbidden"; data: null; message: string };

export function useBookingContact() {
  const [state, setState] = useState<ContactState>({ status: "loading", data: null });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    getBookingContact().then(data => {
      if (active) setState({ status: "ready", data });
    }).catch(error => {
      if (!active) return;
      const forbidden = error instanceof ApiError && error.status === 403;
      const message = forbidden ? "คุณไม่มีสิทธิ์ใช้บริการจองรถ" :
        error instanceof ApiError && error.code === "CONTACT_EMAIL_REQUIRED" ? "บัญชีนี้ยังไม่มีอีเมล กรุณาติดต่อผู้ดูแลระบบ" :
        "โหลดเบอร์โทรและ Cost Center ไม่สำเร็จ กรุณาลองใหม่";
      setState({ status: forbidden ? "forbidden" : "error", data: null, message });
    });
    return () => { active = false; };
  }, [attempt]);
  const retry = useCallback(() => {
    setState({ status: "loading", data: null });
    setAttempt(value => value + 1);
  }, []);
  return { ...state, retry };
}
