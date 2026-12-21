"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, CarFront, Pencil, Search, SlidersHorizontal, User, X, Car } from "lucide-react";
import { AnimatedDropdown } from "../vehicles/dropdown";

const ADMIN_USERS_STORAGE_KEY = "bambam.carBooking.adminUsers.v1";

type UserRole = "employee" | "approver" | "admin";

type BookingUserItem = {
  id: string;
  name: string;
  email: string;
  phone: string;
  costCenter: string;
  role: UserRole;
  active: boolean;
};

const INITIAL_USERS: BookingUserItem[] = [
  { id: "u1", name: "กมล ใจดี", email: "kamon@scg.com", phone: "081-234-5678", costCenter: "CC-1020", role: "employee", active: true },
  { id: "u2", name: "สมชาย ก.", email: "somchai.k@scg.com", phone: "082-345-6789", costCenter: "CC-1001", role: "approver", active: true },
  { id: "u3", name: "นิรันดร์ พ.", email: "niran.p@scg.com", phone: "083-456-7890", costCenter: "CC-1002", role: "approver", active: true },
  { id: "u4", name: "วนิดา ส.", email: "wanida.s@scg.com", phone: "084-567-8901", costCenter: "CC-2010", role: "admin", active: true },
  { id: "u5", name: "ธนา ช.", email: "thana.c@scg.com", phone: "085-678-9012", costCenter: "CC-1025", role: "employee", active: false },
];

const ROLE_META: Record<UserRole, { label: string; badgeClass: string }> = {
  employee: { label: "พนักงาน", badgeClass: "bg-slate-100 text-slate-700 border border-slate-200" },
  approver: { label: "ผู้อนุมัติ", badgeClass: "bg-blue-50 text-blue-700 border border-blue-200" },
  admin: { label: "แอดมิน", badgeClass: "bg-violet-50 text-violet-700 border border-violet-200" },
};

export default function AdminUsersPage() {
  const [users, setUsers] = useState<BookingUserItem[]>(INITIAL_USERS);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | UserRole>("all");
  const [filterOpen, setFilterOpen] = useState(false);

  const [editingUser, setEditingUser] = useState<BookingUserItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editCostCenter, setEditCostCenter] = useState("");
  const [editRole, setEditRole] = useState<UserRole>("employee");
  const [editActive, setEditActive] = useState(true);
  const [editError, setEditError] = useState("");

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(ADMIN_USERS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setUsers(parsed as BookingUserItem[]);
      }
    } catch {
      // Ignore storage read errors.
    }
  }, []);

  const updateUsers = (updater: (prev: BookingUserItem[]) => BookingUserItem[]) => {
    setUsers((prev) => {
      const next = updater(prev);
      try {
        window.localStorage.setItem(ADMIN_USERS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage write errors.
      }
      return next;
    });
  };

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => {
      const okRole = roleFilter === "all" || u.role === roleFilter;
      const okQuery =
        !q || `${u.name} ${u.email} ${u.phone} ${u.costCenter}`.toLowerCase().includes(q);
      return okRole && okQuery;
    });
  }, [users, query, roleFilter]);

  const toggleActive = (id: string) => {
    updateUsers((prev) => prev.map((u) => (u.id === id ? { ...u, active: !u.active } : u)));
  };

  const openEditUser = (u: BookingUserItem) => {
    setEditingUser(u);
    setEditName(u.name);
    setEditEmail(u.email);
    setEditPhone(u.phone);
    setEditCostCenter(u.costCenter);
    setEditRole(u.role);
    setEditActive(u.active);
    setEditError("");
  };

  const handleSaveUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    if (!editName.trim() || !editEmail.trim()) {
      setEditError("กรุณากรอกชื่อ-สกุล และอีเมลให้ครบถ้วน");
      return;
    }
    const updated: BookingUserItem = {
      ...editingUser,
      name: editName.trim(),
      email: editEmail.trim(),
      phone: editPhone.trim(),
      costCenter: editCostCenter.trim(),
      role: editRole,
      active: editActive,
    };
    updateUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
    setEditingUser(null);
  };

  return (
    <div className="w-full px-4 py-4 pb-24 lg:py-6 lg:pb-12">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link href="/car-booking" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
          <ArrowLeft className="size-4" />
          กลับหน้าจองรถ
        </Link>
        <Link
          href="/car-booking/admin/vehicles"
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border bg-white px-3.5 text-xs font-semibold text-foreground shadow-2xs transition hover:border-primary/40 hover:bg-primary/5 hover:text-primary sm:text-sm"
        >
          <Car className="size-5" />
          จัดการรถ
        </Link>
      </div>

      <section className="rounded-2xl border bg-card p-4 shadow-xs lg:p-6">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <h1 className="text-lg font-bold">จัดการบัญชีผู้ใช้</h1>
            <span className="inline-grid h-6 min-w-6 place-items-center rounded-full bg-secondary px-2 text-[13px] font-bold text-primary">
              {visible.length}
            </span>
          </div>
          <span className="text-xs text-muted-foreground">สิทธิ์การเข้าใช้งานระบบจองรถส่วนกลาง</span>
        </div>

        <div className="relative mb-4">
          <div className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ค้นหาชื่อ, อีเมล, เบอร์โทร, Cost Center"
                className="h-11 w-full rounded-lg border bg-[#f1f3f6] pr-3.5 pl-10 text-sm outline-none focus:border-primary"
              />
            </div>
            <button
              type="button"
              onClick={() => setFilterOpen((v) => !v)}
              className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg border bg-[#f1f3f6] px-3.5 text-sm font-medium whitespace-nowrap hover:bg-muted"
            >
              <SlidersHorizontal className="size-4" />
              <span>ตัวกรอง</span>
            </button>
          </div>

          {filterOpen && (
            <div className="absolute top-full right-0 z-20 mt-1.5 w-52 rounded-2xl border bg-card py-2 shadow-lg">
              <div className="px-4 py-.5 text-xs font-semibold text-muted-foreground"></div>
              {[
                { key: "all" as const, label: "ทั้งหมด" },
                { key: "employee" as const, label: "พนักงาน" },
                { key: "approver" as const, label: "ผู้อนุมัติ" },
                { key: "admin" as const, label: "แอดมิน" },
              ].map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setRoleFilter(item.key);
                    setFilterOpen(false);
                  }}
                  className="flex w-full items-center justify-between px-4 py-2 text-left text-sm hover:bg-muted"
                >
                  <span>{item.label}</span>
                  <span>{roleFilter === item.key ? "✓" : ""}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Mobile list */}
        <div className="grid gap-3 lg:hidden">
          {visible.map((u) => {
            const roleMeta = ROLE_META[u.role];
            return (
              <article key={u.id} className="rounded-2xl border bg-card p-3.5 shadow-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-secondary text-primary">
                      <User className="size-5" />
                    </span>
                    <div>
                      <h2 className="text-sm font-bold">{u.name}</h2>
                      <p className="text-xs text-muted-foreground">{u.email}</p>
                    </div>
                  </div>
                  <span className={`inline-flex shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${roleMeta.badgeClass}`}>
                    {roleMeta.label}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span>โทร: {u.phone}</span>
                  <span>Cost Center: {u.costCenter}</span>
                </div>
                <div className="mt-3 flex items-center justify-between gap-2 border-t pt-2.5">
                  <span className={`text-xs font-semibold ${u.active ? "text-emerald-700" : "text-muted-foreground"}`}>
                    {u.active ? "เปิดใช้งาน" : "ระงับชั่วคราว"}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditUser(u)}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold text-amber-700 hover:bg-amber-50"
                    >
                      <Pencil className="size-3.5" />
                      แก้ไข
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleActive(u.id)}
                      className="h-8 rounded-lg border px-3 text-xs font-semibold text-primary hover:bg-secondary"
                    >
                      {u.active ? "ระงับสิทธิ์" : "เปิดใช้งาน"}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        {/* Desktop table */}
        <div className="hidden overflow-x-auto lg:-mx-6 lg:block">
          <table className="w-full table-fixed border-collapse text-left text-sm">
            <thead>
              <tr className="border-y border-border bg-muted/60 text-[13px] font-semibold text-muted-foreground">
                <th className="w-[26%] py-3 pr-3 pl-6 font-medium">ชื่อ-สกุล / อีเมล</th>
                <th className="w-[16%] py-3 px-2.5 font-medium">เบอร์โทร</th>
                <th className="w-[14%] py-3 px-2.5 font-medium">Cost Center</th>
                <th className="w-[14%] py-3 px-2.5 font-medium">บทบาท</th>
                <th className="w-[14%] py-3 px-2.5 font-medium">สถานะ</th>
                <th className="w-[16%] py-3 pr-6 pl-2.5 text-right font-medium">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {visible.map((u) => {
                const roleMeta = ROLE_META[u.role];
                return (
                  <tr key={u.id} className="hover:bg-muted/30">
                    <td className="py-3.5 pr-3 pl-6">
                      <div className="font-semibold text-foreground">{u.name}</div>
                      <div className="text-xs text-muted-foreground">{u.email}</div>
                    </td>
                    <td className="py-3.5 px-2.5 text-xs">{u.phone}</td>
                    <td className="py-3.5 px-2.5 text-xs font-medium">{u.costCenter}</td>
                    <td className="py-3.5 px-2.5">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${roleMeta.badgeClass}`}>
                        {roleMeta.label}
                      </span>
                    </td>
                    <td className="py-3.5 px-2.5">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${u.active ? "bg-emerald-50 text-emerald-700" : "bg-muted text-muted-foreground"}`}>
                        {u.active ? "เปิดใช้งาน" : "ระงับชั่วคราว"}
                      </span>
                    </td>
                    <td className="py-3.5 pr-6 pl-2.5 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditUser(u)}
                          title="แก้ไขบัญชี"
                          className="inline-flex h-9 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold text-amber-700 hover:border-amber-300 hover:bg-amber-50"
                        >
                          <Pencil className="size-3.5" />
                          แก้ไข
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleActive(u.id)}
                          className="h-9 rounded-lg border px-3 text-xs font-semibold text-primary hover:border-primary hover:bg-[#eff2ff]"
                        >
                          {u.active ? "ระงับสิทธิ์" : "เปิดใช้งาน"}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Edit User Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border bg-white shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-white px-5 py-3.5">
              <h2 className="text-base font-bold text-foreground">แก้ไขบัญชีผู้ใช้</h2>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="size-4" />
              </button>
            </div>

            <form onSubmit={handleSaveUser} className="space-y-4 p-5">
              {editError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-sm text-red-700">
                  {editError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-foreground">ชื่อ-สกุล *</span>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="h-10 w-full rounded-lg border bg-white px-3 text-sm outline-none focus:border-primary"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-foreground">อีเมล *</span>
                  <input
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="h-10 w-full rounded-lg border bg-white px-3 text-sm outline-none focus:border-primary"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-foreground">เบอร์โทร</span>
                  <input
                    type="text"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="h-10 w-full rounded-lg border bg-white px-3 text-sm outline-none focus:border-primary"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-foreground">Cost Center</span>
                  <input
                    type="text"
                    value={editCostCenter}
                    onChange={(e) => setEditCostCenter(e.target.value)}
                    className="h-10 w-full rounded-lg border bg-white px-3 text-sm outline-none focus:border-primary"
                  />
                </label>

                <div className="block space-y-1">
                  <span className="block text-xs font-medium text-foreground">บทบาท</span>
                  <AnimatedDropdown
                    value={editRole}
                    onChange={(val) => setEditRole(val as UserRole)}
                    roundedClass="rounded-lg"
                    options={[
                      { value: "employee", label: "พนักงาน" },
                      { value: "approver", label: "ผู้อนุมัติ" },
                      { value: "admin", label: "แอดมิน" },
                    ]}
                  />
                </div>

                <div className="block space-y-1">
                  <span className="block text-xs font-medium text-foreground">สถานะ</span>
                  <AnimatedDropdown
                    value={editActive ? "active" : "inactive"}
                    onChange={(val) => setEditActive(val === "active")}
                    roundedClass="rounded-lg"
                    options={[
                      { value: "active", label: "เปิดใช้งาน" },
                      { value: "inactive", label: "ระงับชั่วคราว" },
                    ]}
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t pt-4">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="inline-flex h-9 items-center rounded-lg border bg-white px-4 text-sm font-medium text-foreground hover:bg-slate-50"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-white hover:bg-primary/90"
                >
                  บันทึกการแก้ไข
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
