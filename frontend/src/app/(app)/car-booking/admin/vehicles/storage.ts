import { appPath } from "@/lib/app-path";

export type VehicleCategory = "Sedan" | "SUV" | "Pickup" | "Van";
export type VehicleStatus = "active" | "inactive";

export interface AdminVehicle {
  id: string;
  code: string; // e.g. "กข-1234"
  model: string; // e.g. "Toyota Corolla Altis 1.6 G"
  category: VehicleCategory;
  type: string; // e.g. "เก๋ง", "กระบะ", "car"
  seats: number;
  company: string; // e.g. "All", "CPAC", "SCG"
  status: VehicleStatus;
  pickupLocation: string; // e.g. "อาคาร 1 / คุณอนันตพร ส. / 063-485-1959"
  imageUrl: string;
}

/** Bundled `/brand/...` pictures need the base path; uploads (`data:`) and full URLs are used as they are. */
export const resolveVehicleImage = (src: string) =>
  src.startsWith("data:") || src.startsWith("http") ? src : appPath(src);

export const ADMIN_VEHICLES_STORAGE_KEY = "bambam.carBooking.adminVehicles.v2";

export const VEHICLE_CATEGORY_OPTIONS: { value: VehicleCategory; label: string }[] = [
  { value: "Sedan", label: "Sedan (เก๋ง)" },
  { value: "SUV", label: "SUV" },
  { value: "Pickup", label: "Pickup (กระบะ)" },
  { value: "Van", label: "Van (ตู้)" },
];

export const VEHICLE_COMPANY_OPTIONS = ["All", "CPAC", "SCG"] as const;

export const INITIAL_ADMIN_VEHICLES: AdminVehicle[] = [
  {
    id: "v-1",
    code: "3ขข-5504",
    model: "TOYOTA CAMRY 2.5 Sport 2WD A/T",
    category: "Sedan",
    type: "car",
    seats: 5,
    company: "All",
    status: "active",
    pickupLocation: "ที่จอดหน้าอาคาร 1 (ฝั่งสำนักงานใหญ่) / คุณอนันตพร ส. / 063-485-1959",
    imageUrl: "/brand/camry.png",
  },
  {
    id: "v-2",
    code: "4ขย-5932",
    model: "TOYOTA Altis 1.6G 2WD A/T",
    category: "Sedan",
    type: "car",
    seats: 5,
    company: "All",
    status: "active",
    pickupLocation: "อาคาร 2 (ฝั่งสำนักงานใหญ่) / คุณอนันตพร ส. / 063-485-1959",
    imageUrl: "/brand/Toyota%20Corolla%20Altis%201.6%20G.webp",
  },
  {
    id: "v-3",
    code: "4ขต-5483",
    model: "TOYOTA Yaris Ativ 1.2 Sport 2WD A/T",
    category: "Sedan",
    type: "car",
    seats: 5,
    company: "All",
    status: "active",
    pickupLocation: "หน้าอาคารสถานพยาบาล (ฝั่งสำนักงานใหญ่) / คุณอนันตพร ส. / 063-485-1959",
    imageUrl: "/brand/Toyota%20Yaris%201.2%20.png",
  },
  {
    id: "v-4",
    code: "2ขจ-409",
    model: "TOYOTA VIOS Minor Change 2019 1.5 Entry A/T",
    category: "Sedan",
    type: "car",
    seats: 5,
    company: "All",
    status: "active",
    pickupLocation: "ที่จอดรอบอาคาร 2 (ฝั่งสำนักงานใหญ่) / คุณอนันตพร ส. / 063-485-1959",
    imageUrl: "/brand/Toyota%20Vios%201.5%20Entry%20AT.png",
  },
  {
    id: "v-5",
    code: "2ขณ-4582",
    model: "TOYOTA VIOS Minor Change 2019 1.5 Entry A/T",
    category: "Sedan",
    type: "car",
    seats: 5,
    company: "All",
    status: "active",
    pickupLocation: "ที่จอดโซนช่อง 1 (ฝั่งสำนักงานใหญ่) / คุณอนันตพร ส. / 063-485-1959",
    imageUrl: "/brand/Toyota%20Vios%201.5%20Entry%20AT.png",
  },
  {
    id: "v-6",
    code: "2ขษ-2960",
    model: "TOYOTA Vios 1.5 Entry A/T",
    category: "Sedan",
    type: "เก๋ง",
    seats: 4,
    company: "All",
    status: "active",
    pickupLocation: "ที่จอดโซนช่อง 2 (ฝั่งสำนักงานใหญ่) / คุณอนันตพร ส. / 063-485-1959",
    imageUrl: "/brand/Toyota%20Vios%201.5%20Entry%20AT.png",
  },
  {
    id: "v-7",
    code: "2ขผ-6343",
    model: "TOYOTA Vios 1.5 Entry AT",
    category: "Sedan",
    type: "เก๋ง",
    seats: 4,
    company: "All",
    status: "active",
    pickupLocation: "ที่จอดโซนช่อง 3 (ฝั่งสำนักงานใหญ่) / คุณอนันตพร ส. / 063-485-1959",
    imageUrl: "/brand/Toyota%20Vios%201.5%20Entry%20AT.png",
  },
  {
    id: "v-8",
    code: "2ขบ-2983",
    model: "TOYOTA Vios 1.5 Entry AT",
    category: "Sedan",
    type: "เก๋ง",
    seats: 4,
    company: "All",
    status: "active",
    pickupLocation: "ที่จอดโซนช่อง 4 (ฝั่งสำนักงานใหญ่) / คุณอนันตพร ส. / 063-485-1959",
    imageUrl: "/brand/Toyota%20Vios%201.5%20Entry%20AT.png",
  },
  {
    id: "v-9",
    code: "4ขฮ-580",
    model: "TOYOTA Yaris",
    category: "Sedan",
    type: "เก๋ง",
    seats: 4,
    company: "All",
    status: "active",
    pickupLocation: "ที่จอดโซนช่อง 5 (ฝั่งสำนักงานใหญ่) / คุณอนันตพร ส. / 063-485-1959",
    imageUrl: "/brand/Toyota%20Yaris%201.2%20.png",
  },
  {
    id: "v-10",
    code: "4ขจ-3848",
    model: "TOYOTA CAMRY 2.5 Sport 2WD A/T",
    category: "Sedan",
    type: "เก๋ง",
    seats: 5,
    company: "All",
    status: "active",
    pickupLocation: "หน้า-หลัง อ.CCTC (ฝั่ง Riverside) / คุณสุรชัย ว. / 081-234-5678",
    imageUrl: "/brand/camry.png",
  },
];

export function loadAdminVehicles(): AdminVehicle[] {
  if (typeof window === "undefined") return INITIAL_ADMIN_VEHICLES;
  try {
    const raw = window.localStorage.getItem(ADMIN_VEHICLES_STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(
        ADMIN_VEHICLES_STORAGE_KEY,
        JSON.stringify(INITIAL_ADMIN_VEHICLES),
      );
      return INITIAL_ADMIN_VEHICLES;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed as AdminVehicle[];
    }
  } catch {
    // Ignore storage read errors and fall back to initial list.
  }
  return INITIAL_ADMIN_VEHICLES;
}

export function saveAdminVehicles(vehicles: AdminVehicle[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ADMIN_VEHICLES_STORAGE_KEY, JSON.stringify(vehicles));
  } catch {
    // Ignore quota or storage write errors.
  }
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("ไม่สามารถอ่านไฟล์รูปภาพได้"));
    };
    reader.onerror = () => reject(new Error("ไม่สามารถอ่านไฟล์รูปภาพได้"));
    reader.readAsDataURL(file);
  });
}
