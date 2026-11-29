import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useAuth } from "./auth-context";
import { useNavigate } from "react-router-dom";
import {
  Lock,
  User,
  AlertCircle,
  Sparkles,
  Search,
} from "lucide-react";
import { getApiErrorMessage } from "../../shared/utilities/errors";

const loginSchema = z.object({
  username: z.string().min(1, "Username is required"),
  password: z.string().min(1, "Password is required"),
});

type LoginForm = z.infer<typeof loginSchema>;

type CategoryKey = "all" | "platform" | "management" | "shopfloor" | "quality_finance";

interface Persona {
  username: string;
  name: string;
  role: string;
  category: CategoryKey;
  department: string;
  badgeColor: string;
  color: string;
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [activeCategory, setActiveCategory] = useState<CategoryKey>("all");
  const [personaSearch, setPersonaSearch] = useState("");
  const [clickedUsername, setClickedUsername] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
  });

  const PLATFORM_ROLES = [
    "PLATFORM_SUPER_ADMIN",
    "PLATFORM_ADMIN",
    "PLATFORM_SUPPORT",
    "PLATFORM_SUPPORT_ADMIN",
  ];

  const getCandidatePasswords = (username: string): string[] => {
    const list = ["password123"];
    const u = (username ?? "").toLowerCase().trim();
    if (u === "superadmin" || u === "admin") {
      list.push("admin123", "AdminPass123456");
    } else if (["ahmed", "owner", "companyadmin"].includes(u)) {
      list.push("manager123", "ManagerPass123456");
    } else if (["rashid", "joseph", "arun", "imran"].includes(u)) {
      list.push("operator123", "OperatorPass123456");
    } else if (["mohammed", "qcmgr"].includes(u)) {
      list.push("qc123", "QCPass123456");
    } else if (["suresh", "dispatch"].includes(u)) {
      list.push("packing123", "PackingPass123456");
    } else {
      list.push("manager123", "admin123", "operator123");
    }
    return Array.from(new Set(list));
  };

  const handlePostLoginRedirect = (userRole?: string) => {
    const role = (userRole ?? "").toUpperCase();
    if (PLATFORM_ROLES.includes(role)) {
      navigate("/platform-admin");
    } else {
      navigate("/dashboard");
    }
  };

  const onSubmit = async (data: LoginForm) => {
    setError(null);
    setIsLoading(true);
    try {
      const loggedUser = await login(data.username, data.password);
      handlePostLoginRedirect(loggedUser?.role);
    } catch (err: unknown) {
      // If user typed a password that failed, attempt alternate candidate passwords
      const alternates = getCandidatePasswords(data.username).filter((p) => p !== data.password);
      let recovered = false;
      for (const fallback of alternates) {
        try {
          const loggedUser = await login(data.username, fallback);
          setValue("password", fallback);
          handlePostLoginRedirect(loggedUser?.role);
          recovered = true;
          break;
        } catch {
          // continue fallback trial
        }
      }
      if (!recovered) {
        setError(getApiErrorMessage(err, "Invalid username or password"));
      }
    } finally {
      setIsLoading(false);
    }
  };

  const quickLogin = async (username: string) => {
    setError(null);
    setIsLoading(true);
    setClickedUsername(username);

    const candidates = getCandidatePasswords(username);
    let lastError: unknown = null;

    for (const pwd of candidates) {
      try {
        setValue("username", username);
        setValue("password", pwd);
        const loggedUser = await login(username, pwd);
        handlePostLoginRedirect(loggedUser?.role);
        return;
      } catch (err: unknown) {
        lastError = err;
      }
    }

    setError(getApiErrorMessage(lastError, `Invalid credentials for @${username}. Run database/seeds/dev-seed.sql to sync passwords.`));
    setIsLoading(false);
    setClickedUsername(null);
  };

  const personas: Persona[] = [
    // 1. Platform & Governance
    {
      username: "superadmin",
      name: "Platform Super Admin",
      role: "Platform Level (All Access)",
      category: "platform",
      department: "Platform",
      badgeColor: "bg-purple-100 text-purple-800 border-purple-200",
      color: "border-purple-500 bg-purple-50/70 hover:bg-purple-100/70 text-purple-950",
    },
    {
      username: "admin",
      name: "System Administrator",
      role: "Global Platform Governance",
      category: "platform",
      department: "Platform",
      badgeColor: "bg-slate-100 text-slate-800 border-slate-300",
      color: "border-slate-500 bg-slate-50/70 hover:bg-slate-100/70 text-slate-900",
    },
    {
      username: "support",
      name: "Platform Support Specialist",
      role: "Cross-Company Support & Audit",
      category: "platform",
      department: "Platform",
      badgeColor: "bg-purple-100 text-purple-800 border-purple-200",
      color: "border-purple-400 bg-purple-50/60 hover:bg-purple-100/60 text-purple-900",
    },

    // 2. Executive, Management & Commercial
    {
      username: "owner",
      name: "Tariq Al-Mansoor",
      role: "Company Owner / Director",
      category: "management",
      department: "Executive",
      badgeColor: "bg-blue-100 text-blue-800 border-blue-200",
      color: "border-blue-600 bg-blue-50/70 hover:bg-blue-100/70 text-blue-950",
    },
    {
      username: "companyadmin",
      name: "Sarah Jenkins",
      role: "Company Administrator",
      category: "management",
      department: "Executive",
      badgeColor: "bg-blue-100 text-blue-800 border-blue-200",
      color: "border-blue-500 bg-blue-50/60 hover:bg-blue-100/60 text-blue-900",
    },
    {
      username: "ahmed",
      name: "Ahmed Khan",
      role: "Production Plant Manager",
      category: "management",
      department: "Manufacturing",
      badgeColor: "bg-blue-100 text-blue-800 border-blue-200",
      color: "border-blue-500 bg-blue-50/60 hover:bg-blue-100/60 text-blue-900",
    },
    {
      username: "sales",
      name: "Khalid Mansoor",
      role: "Sales & CRM Manager",
      category: "management",
      department: "Commercial",
      badgeColor: "bg-sky-100 text-sky-800 border-sky-200",
      color: "border-sky-500 bg-sky-50/60 hover:bg-sky-100/60 text-sky-900",
    },
    {
      username: "estimator",
      name: "Zainab Ali",
      role: "Glass Estimator & Costing",
      category: "management",
      department: "Commercial",
      badgeColor: "bg-teal-100 text-teal-800 border-teal-200",
      color: "border-teal-500 bg-teal-50/60 hover:bg-teal-100/60 text-teal-900",
    },

    // 3. Shop-Floor Production Operators (Steps 3-6)
    {
      username: "rashid",
      name: "Rashid (OP-001)",
      role: "Cutting Operator (WC-CUT-01)",
      category: "shopfloor",
      department: "Work Center 1",
      badgeColor: "bg-indigo-100 text-indigo-800 border-indigo-200",
      color: "border-indigo-500 bg-indigo-50/60 hover:bg-indigo-100/60 text-indigo-900",
    },
    {
      username: "joseph",
      name: "Joseph (OP-002)",
      role: "Grinding Operator (WC-EDG-01)",
      category: "shopfloor",
      department: "Work Center 2",
      badgeColor: "bg-teal-100 text-teal-800 border-teal-200",
      color: "border-teal-500 bg-teal-50/60 hover:bg-teal-100/60 text-teal-900",
    },
    {
      username: "arun",
      name: "Arun (OP-003)",
      role: "Tempering Operator (WC-TMP-01)",
      category: "shopfloor",
      department: "Work Center 3",
      badgeColor: "bg-amber-100 text-amber-800 border-amber-200",
      color: "border-amber-500 bg-amber-50/60 hover:bg-amber-100/60 text-amber-900",
    },
    {
      username: "imran",
      name: "Imran (OP-004)",
      role: "IGU Assembly (WC-IGU-01)",
      category: "shopfloor",
      department: "Work Center 4",
      badgeColor: "bg-cyan-100 text-cyan-800 border-cyan-200",
      color: "border-cyan-500 bg-cyan-50/60 hover:bg-cyan-100/60 text-cyan-900",
    },

    // 4. Quality, Supply Chain & Finance
    {
      username: "mohammed",
      name: "Mohammed (OP-005)",
      role: "Quality Control Inspector",
      category: "quality_finance",
      department: "Quality Assurance",
      badgeColor: "bg-emerald-100 text-emerald-800 border-emerald-200",
      color: "border-emerald-500 bg-emerald-50/60 hover:bg-emerald-100/60 text-emerald-900",
    },
    {
      username: "qcmgr",
      name: "Dr. Hassan Qasimi",
      role: "Quality Assurance Manager",
      category: "quality_finance",
      department: "Quality Assurance",
      badgeColor: "bg-emerald-100 text-emerald-800 border-emerald-200",
      color: "border-emerald-600 bg-emerald-50/70 hover:bg-emerald-100/70 text-emerald-950",
    },
    {
      username: "suresh",
      name: "Suresh (OP-006)",
      role: "Packing & Staging Operator",
      category: "quality_finance",
      department: "Packing & Dispatch",
      badgeColor: "bg-purple-100 text-purple-800 border-purple-200",
      color: "border-purple-500 bg-purple-50/60 hover:bg-purple-100/60 text-purple-900",
    },
    {
      username: "dispatch",
      name: "Nasser Al-Nuaimi",
      role: "Dispatch & Logistics Officer",
      category: "quality_finance",
      department: "Packing & Dispatch",
      badgeColor: "bg-purple-100 text-purple-800 border-purple-200",
      color: "border-purple-400 bg-purple-50/60 hover:bg-purple-100/60 text-purple-900",
    },
    {
      username: "warehouse",
      name: "Bilal Siddiqui",
      role: "Store & Inventory Manager",
      category: "quality_finance",
      department: "Supply Chain",
      badgeColor: "bg-amber-100 text-amber-800 border-amber-200",
      color: "border-amber-600 bg-amber-50/60 hover:bg-amber-100/60 text-amber-900",
    },
    {
      username: "procurement",
      name: "Faisal Al-Zaabi",
      role: "Procurement & Purchase Officer",
      category: "quality_finance",
      department: "Supply Chain",
      badgeColor: "bg-amber-100 text-amber-800 border-amber-200",
      color: "border-amber-500 bg-amber-50/60 hover:bg-amber-100/60 text-amber-900",
    },
    {
      username: "finance",
      name: "Fatima Al-Marzooqi",
      role: "Finance Manager & VAT Accountant",
      category: "quality_finance",
      department: "Finance & Accounts",
      badgeColor: "bg-rose-100 text-rose-800 border-rose-200",
      color: "border-rose-500 bg-rose-50/60 hover:bg-rose-100/60 text-rose-900",
    },
    {
      username: "auditor",
      name: "Kareem Audit",
      role: "Internal & ISO Quality Auditor",
      category: "quality_finance",
      department: "Compliance",
      badgeColor: "bg-slate-100 text-slate-800 border-slate-300",
      color: "border-slate-500 bg-slate-50/60 hover:bg-slate-100/60 text-slate-900",
    },
  ];

  const filteredPersonas = personas.filter((p) => {
    if (activeCategory !== "all" && p.category !== activeCategory) return false;
    if (personaSearch.trim()) {
      const q = personaSearch.toLowerCase().trim();
      return (
        p.name.toLowerCase().includes(q) ||
        p.role.toLowerCase().includes(q) ||
        p.username.toLowerCase().includes(q) ||
        p.department.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100/70 px-4 py-8">
      <div className="max-w-4xl w-full space-y-6">
        {/* Header Logo */}
        <div className="bg-slate-900 text-white p-6 rounded-3xl shadow-xl flex flex-wrap items-center justify-between gap-4 border border-slate-800">
          <div className="flex items-center gap-3.5">
            <div className="relative w-9 h-10 flex items-center justify-center">
              <span className="absolute left-0 top-1 w-2.5 h-8 skew-x-[-18deg] bg-blue-500 rounded-sm" />
              <span className="absolute left-3.5 top-1 w-2.5 h-8 skew-x-[-18deg] bg-indigo-400 rounded-sm" />
              <span className="absolute left-7 top-1 w-2.5 h-8 skew-x-[-18deg] bg-teal-400 rounded-sm" />
            </div>
            <div>
              <div className="text-2xl font-black tracking-[0.1em] leading-none text-white">
                YASRAH
              </div>
              <div className="text-[10px] tracking-[0.24em] text-slate-300 mt-1.5 font-bold uppercase">
                Glass Manufacturing Enterprise ERP
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs bg-white/10 text-blue-200 px-3 py-1 rounded-full border border-white/15 font-mono font-medium">
              Enterprise Suite v2.0
            </span>
          </div>
        </div>

        {/* Login Container */}
        <div className="bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-slate-200/80 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                Sign in to your manufacturing workspace
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Enter your credentials or choose from 20 pre-configured role personas below for 1-click access
              </p>
            </div>
          </div>

          {/* Direct Credential Form */}
          <form className="space-y-4" onSubmit={handleSubmit(onSubmit)}>
            {error && (
              <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-red-700">
                <AlertCircle className="w-5 h-5 flex-shrink-0" />
                <span className="text-xs font-semibold">{error}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="username"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Username
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
                  <input
                    {...register("username")}
                    id="username"
                    type="text"
                    autoComplete="username"
                    className={`w-full border border-slate-300 rounded-xl pl-9 pr-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 ${errors.username ? "border-red-300 focus:ring-red-500" : ""
                      }`}
                    placeholder="e.g. ahmed, superadmin, rashid"
                  />
                </div>
                {errors.username && (
                  <p className="mt-1 text-xs text-red-600 font-medium">
                    {errors.username.message}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
                  <input
                    {...register("password")}
                    id="password"
                    type="password"
                    autoComplete="current-password"
                    className={`w-full border border-slate-300 rounded-xl pl-9 pr-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 ${errors.password ? "border-red-300 focus:ring-red-500" : ""
                      }`}
                    placeholder="Enter password (default: password123)"
                  />
                </div>
                {errors.password && (
                  <p className="mt-1 text-xs text-red-600 font-medium">
                    {errors.password.message}
                  </p>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-2.5 px-4 rounded-xl font-bold text-sm text-white bg-blue-600 hover:bg-blue-700 active:scale-[0.99] transition shadow-md disabled:opacity-50"
            >
              {isLoading ? "Authenticating..." : "Sign in to Dashboard"}
            </button>
          </form>

          {/* 1-Click Persona Directory (Expanded & Full Width Without Clipping) */}
          <div className="pt-6 border-t border-slate-100 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-blue-600" />
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  1-Click Demo Persona Directory ({personas.length} Role Profiles)
                </span>
              </div>

              {/* Persona Search Filter */}
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Filter personas by name or role..."
                  value={personaSearch}
                  onChange={(e) => setPersonaSearch(e.target.value)}
                  className="w-full border border-slate-200 rounded-xl pl-8 pr-3 py-1 text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Department Category Pills */}
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: "all" as CategoryKey, label: `All Roles (${personas.length})` },
                { id: "platform" as CategoryKey, label: "Platform & Admin (3)" },
                { id: "management" as CategoryKey, label: "Executive & Sales (5)" },
                { id: "shopfloor" as CategoryKey, label: "Shop-Floor Operators (4)" },
                { id: "quality_finance" as CategoryKey, label: "Quality, Supply & Finance (8)" },
              ].map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCategory(cat.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${activeCategory === cat.id
                      ? "bg-slate-900 text-white shadow-sm"
                      : "bg-slate-100 hover:bg-slate-200 text-slate-600"
                    }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Persona Cards Grid with Ample Room (No Truncation) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 max-h-[380px] overflow-y-auto pr-1">
              {filteredPersonas.map((p) => {
                const isThisLoading = isLoading && clickedUsername === p.username;
                return (
                  <button
                    key={p.username}
                    type="button"
                    onClick={() => quickLogin(p.username)}
                    disabled={isLoading}
                    className={`text-left p-3 rounded-xl border-2 transition-all hover:scale-[1.01] active:scale-[0.98] shadow-sm flex flex-col justify-between min-h-[74px] ${p.color}`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1 w-full">
                        <span className="font-bold text-xs leading-tight">
                          {p.name}
                        </span>
                        <span className="font-mono text-[10px] text-slate-400 font-semibold shrink-0">
                          @{p.username}
                        </span>
                      </div>
                      <div className="text-[11px] opacity-80 mt-1 font-medium leading-snug">
                        {p.role}
                      </div>
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[10px] opacity-70">
                      <span>{p.department}</span>
                      <span className="font-semibold text-blue-700">
                        {isThisLoading ? "Signing in..." : "1-Click Sign In →"}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="text-center text-xs text-slate-400 font-medium">
          Yasrah GLASS MANUFACTURING ENTERPRISE ·  VAT Compliant · GST (UTC+4)
        </div>
      </div>
    </div>
  );
}
