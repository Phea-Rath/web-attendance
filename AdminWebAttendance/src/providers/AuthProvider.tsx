"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import {
  type ConfirmationResult,
  type User,
  RecaptchaVerifier,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithCustomToken,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
} from "firebase/auth";
import {
  Timestamp,
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { auth, db, googleProvider, appleProvider } from "@/lib/firebase/config";
import { ApiRejectedError, callFunction } from "@/lib/api/client";
import { formatPhoneCambodia } from "@/lib/utils/time";
import {
  type Profile,
  type UserSettings,
  profileFromMap,
  userSettingsFromMap,
} from "@/types/models";
import { useTheme } from "@/providers/ThemeProvider";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import { isValidDeviceCode } from "@/lib/domain/loginDevices";

const WEB_DEVICE_CODE_KEY = "chomnenh_web_device_code";

function getWebDeviceInfo(): { code: string; name: string } {
  if (typeof window === "undefined") {
    return { code: "web-ssr", name: "Web Browser" };
  }
  let code = localStorage.getItem(WEB_DEVICE_CODE_KEY);
  if (!code) {
    code = `WEB-${crypto.randomUUID().slice(0, 12).toUpperCase()}`;
    localStorage.setItem(WEB_DEVICE_CODE_KEY, code);
  }
  const ua = navigator.userAgent;
  let browser = "Browser";
  if (ua.includes("Edg/")) browser = "Edge";
  else if (ua.includes("Chrome/")) browser = "Chrome";
  else if (ua.includes("Safari/") && !ua.includes("Chrome")) browser = "Safari";
  else if (ua.includes("Firefox/")) browser = "Firefox";

  let os = "Desktop";
  if (ua.includes("Mac OS X")) os = "macOS";
  else if (ua.includes("Windows")) os = "Windows";
  else if (ua.includes("iPhone") || ua.includes("iPad")) os = "iOS";
  else if (ua.includes("Android")) os = "Android";
  else if (ua.includes("Linux")) os = "Linux";

  return { code, name: `Web (${browser} on ${os})` };
}

function generateCompanyCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "CHM";
  for (let i = 0; i < 5; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

interface AuthContextValue {
  user: User | null;
  profile: Profile | null;
  settings: UserSettings | null;
  loading: boolean;
  emailVerificationPending: boolean;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>;
  signInWithPhonePassword: (phone: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signInWithApple: () => Promise<void>;
  sendPhoneOtp: (phone: string, containerId: string) => Promise<ConfirmationResult>;
  verifyPhoneOtpSignIn: (confirmation: ConfirmationResult, code: string) => Promise<void>;
  registerPhoneAccount: (
    confirmation: ConfirmationResult,
    code: string,
    name: string,
    password: string,
    phone: string,
  ) => Promise<void>;
  resetPhonePassword: (
    confirmation: ConfirmationResult,
    code: string,
    newPassword: string,
    phone: string,
  ) => Promise<void>;
  sendForgotPasswordEmail: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshAuthUser: () => Promise<boolean>;
  signOut: () => Promise<void>;
  updateSettings: (partial: Partial<UserSettings>) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const { setDarkMode } = useTheme();
  const { lang, setLang, t } = useI18n();
  const toast = useToast();

  const recordLoginDevice = useCallback(async (uid: string) => {
    try {
      const { code, name } = getWebDeviceInfo();
      if (!isValidDeviceCode(code)) return;

      const devRef = doc(db, "login_devices", uid);
      const devSnap = await getDoc(devRef);
      const now = Timestamp.now();

      if (!devSnap.exists()) {
        await setDoc(
          devRef,
          {
            user_id: uid,
            current_device_code: code,
            current_device_name: name,
            login_at: now,
          },
          { merge: true },
        );
        return;
      }

      const data = devSnap.data();
      const prevCode = String(data.current_device_code ?? "").trim();
      const payload: Record<string, unknown> = {
        user_id: uid,
        current_device_code: code,
        current_device_name: name,
        login_at: now,
      };
      if (prevCode && prevCode !== code) {
        payload.old_device_code = prevCode;
        payload.old_device_name = String(data.current_device_name ?? data.old_device_name ?? name);
      }
      await setDoc(devRef, payload, { merge: true });
    } catch {
      // Non-fatal: login device telemetry shouldn't block login
    }
  }, []);

  const syncUserData = useCallback(
    async (firebaseUser: User, extra?: { name?: string; email?: string; phone?: string }) => {
      const uid = firebaseUser.uid;
      const now = Timestamp.now();

      const userRef = doc(db, "profiles", uid);
      const userSnap = await getDoc(userRef).catch(() => null);

      if (userSnap?.exists()) {
        const existingProfile = profileFromMap(userSnap.data(), userSnap.id);
        if (existingProfile.role && existingProfile.role.toLowerCase() !== "admin") {
          await firebaseSignOut(auth);
          throw new Error(t("adminAccessOnly"));
        }
        if (existingProfile.isActive === false) {
          await firebaseSignOut(auth);
          throw new Error("Your account has been disabled.");
        }
        const updates: Record<string, unknown> = {
          last_login_at: now,
          updated_at: now,
        };
        if (extra?.name && !userSnap.data().name) updates.name = extra.name;
        if (extra?.email && !userSnap.data().email) updates.email = extra.email;
        if (extra?.phone && !userSnap.data().phone) updates.phone = extra.phone;
        await updateDoc(userRef, updates).catch(() => {});
      } else {
        const displayName =
          extra?.name ??
          firebaseUser.displayName ??
          firebaseUser.email?.split("@")[0] ??
          "Admin User";
        // Firestore rules forbid client-creating role == 'admin'; OAuth admins omit role on self-create
        await setDoc(userRef, {
          user_id: uid,
          name: displayName,
          email: extra?.email ?? firebaseUser.email ?? null,
          phone: extra?.phone ?? firebaseUser.phoneNumber ?? null,
          profile_url: firebaseUser.photoURL ?? null,
          is_active: true,
          created_at: now,
          updated_at: now,
          last_login_at: now,
        }).catch(() => {});
      }

      // Ensure at least one default company exists for admin onboarding
      let firstCompanyId: string | null = null;
      try {
        const companiesSnap = await getDocs(
          query(collection(db, "companies"), where("created_by", "==", uid)),
        );
        if (companiesSnap.empty) {
          const ownerName = extra?.name ?? firebaseUser.displayName ?? "My";
          const created = await addDoc(collection(db, "companies"), {
            name: `${ownerName} Company`,
            code: generateCompanyCode(),
            email: extra?.email ?? firebaseUser.email ?? "",
            phone: extra?.phone ?? firebaseUser.phoneNumber ?? "",
            distance: 100,
            created_by: uid,
            created_at: now,
            updated_at: now,
            isolation_v1: true,
          });
          firstCompanyId = created.id;
        } else {
          firstCompanyId = companiesSnap.docs[0].id;
        }
      } catch {
        // Non-fatal company onboarding check
      }

      try {
        const settingsRef = doc(db, "settings", uid);
        const settingsSnap = await getDoc(settingsRef);
        if (!settingsSnap.exists()) {
          await setDoc(
            settingsRef,
            {
              company_id: firstCompanyId,
              darkModeEnabled: false,
              notificationEnabled: true,
              topEmployeeEnabled: true,
              language: lang === "km" ? "Khmer" : "English",
            },
            { merge: true },
          ).catch(() => {});
        }
      } catch {
        // Settings rules require admin/company ownership; fallback to localStorage
      }

      await recordLoginDevice(uid);
    },
    [lang, recordLoginDevice, t],
  );

  useEffect(() => {
    let unsubProfile: (() => void) | null = null;
    let unsubSettings: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }
      if (unsubSettings) {
        unsubSettings();
        unsubSettings = null;
      }

      if (!firebaseUser) {
        setProfile(null);
        setSettings(null);
        setLoading(false);
        return;
      }

      unsubProfile = onSnapshot(
        doc(db, "profiles", firebaseUser.uid),
        (snap) => {
          if (snap.exists()) {
            const parsed = profileFromMap(snap.data(), snap.id);
            if (parsed.role && parsed.role.toLowerCase() !== "admin") {
              toast.error(t("adminAccessOnly"));
              void firebaseSignOut(auth);
              setProfile(null);
              setLoading(false);
              return;
            }
            if (parsed.isActive === false) {
              toast.error(t("accountDisabled"));
              void firebaseSignOut(auth);
              setProfile(null);
              setLoading(false);
              return;
            }
            setProfile(parsed);
          } else {
            setProfile(null);
          }
          setLoading(false);
        },
        () => {
          setLoading(false);
        },
      );

      unsubSettings = onSnapshot(
        doc(db, "settings", firebaseUser.uid),
        (snap) => {
          if (snap.exists()) {
            const parsed = userSettingsFromMap(snap.data());
            setSettings(parsed);
            if (typeof window !== "undefined") {
              if (!localStorage.getItem("chomnenh_theme")) {
                setDarkMode(parsed.darkModeEnabled);
              }
              if (!localStorage.getItem("chomnenh_lang") && parsed.language) {
                setLang(parsed.language.toLowerCase().includes("kh") || parsed.language === "km" ? "km" : "en");
              }
            }
          }
        },
        () => {},
      );
    });

    return () => {
      unsubAuth();
      unsubProfile?.();
      unsubSettings?.();
    };
  }, [setDarkMode, setLang, t, toast]);

  const emailVerificationPending = Boolean(
    user && user.email && !user.emailVerified && user.providerData.every((p) => p.providerId !== "google.com" && p.providerId !== "apple.com"),
  );

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      const res = await callFunction<{ token: string }>("loginEmailUserAdmin", {
        body: { email: email.trim(), password, role: "admin" },
        includeAuth: false,
        lang,
      });
      const cred = await signInWithCustomToken(auth, res.token);
      await syncUserData(cred.user, { email: email.trim() });
    },
    [lang, syncUserData],
  );

  const signUpWithEmail = useCallback(
    async (name: string, email: string, password: string) => {
      const res = await callFunction<{ token: string }>("registerEmailUserAdmin", {
        body: { email: email.trim(), password, name: name.trim(), role: "admin" },
        includeAuth: false,
        lang,
      });
      const cred = await signInWithCustomToken(auth, res.token);
      if (name.trim()) {
        await updateProfile(cred.user, { displayName: name.trim() }).catch(() => {});
      }
      await syncUserData(cred.user, { name: name.trim(), email: email.trim() });
      if (!cred.user.emailVerified) {
        await sendEmailVerification(cred.user).catch(() => {});
      }
    },
    [lang, syncUserData],
  );

  const signInWithPhonePassword = useCallback(
    async (phone: string, password: string) => {
      const formatted = formatPhoneCambodia(phone);
      const res = await callFunction<{ token: string }>("loginPhoneUserAdmin", {
        body: { phoneNumber: formatted, password, role: "admin" },
        includeAuth: false,
        lang,
      });
      const cred = await signInWithCustomToken(auth, res.token);
      await syncUserData(cred.user, { phone: formatted });
    },
    [lang, syncUserData],
  );

  const signInWithGoogle = useCallback(async () => {
    const cred = await signInWithPopup(auth, googleProvider);
    await syncUserData(cred.user);
  }, [syncUserData]);

  const signInWithApple = useCallback(async () => {
    const cred = await signInWithPopup(auth, appleProvider);
    await syncUserData(cred.user);
  }, [syncUserData]);

  // One live reCAPTCHA per container: each send (and every "Resend code")
  // frees the previous widget instead of leaving it behind on the page.
  const recaptchaByContainer = useRef<Record<string, RecaptchaVerifier>>({});

  const sendPhoneOtp = useCallback(async (phone: string, containerId: string) => {
    const formatted = formatPhoneCambodia(phone);
    const previous = recaptchaByContainer.current[containerId];
    if (previous) {
      try {
        previous.clear();
      } catch {
        // Its element may be gone (page left and opened again): nothing to clear.
      }
      delete recaptchaByContainer.current[containerId];
    }
    const verifier = new RecaptchaVerifier(auth, containerId, { size: "invisible" });
    recaptchaByContainer.current[containerId] = verifier;
    try {
      return await signInWithPhoneNumber(auth, formatted, verifier);
    } catch (err) {
      verifier.clear();
      delete recaptchaByContainer.current[containerId];
      throw err;
    }
  }, []);

  const verifyPhoneOtpSignIn = useCallback(
    async (confirmation: ConfirmationResult, code: string) => {
      const cred = await confirmation.confirm(code.trim());
      await syncUserData(cred.user, { phone: cred.user.phoneNumber ?? undefined });
    },
    [syncUserData],
  );

  const registerPhoneAccount = useCallback(
    async (
      confirmation: ConfirmationResult,
      code: string,
      name: string,
      password: string,
      phone: string,
    ) => {
      const cred = await confirmation.confirm(code.trim());
      const formatted = formatPhoneCambodia(phone);
      try {
        await callFunction("registerPhoneUserAdmin", {
          body: {
            phoneNumber: formatted,
            password,
            name: name.trim(),
            uid: cred.user.uid,
            user_id: cred.user.uid,
            role: "admin",
          },
          includeAuth: true,
          lang,
        });
      } catch (err) {
        // The SMS sign-in already happened: leave no half-made session
        // (e.g. the phone belongs to an employee account, 409).
        await firebaseSignOut(auth).catch(() => {});
        throw err;
      }
      await updateProfile(cred.user, { displayName: name.trim() }).catch(() => {});
      await syncUserData(cred.user, { name: name.trim(), phone: formatted });
    },
    [lang, syncUserData],
  );

  const resetPhonePassword = useCallback(
    async (
      confirmation: ConfirmationResult,
      code: string,
      newPassword: string,
      phone: string,
    ) => {
      const cred = await confirmation.confirm(code.trim());
      const formatted = formatPhoneCambodia(phone);
      try {
        await callFunction("resetPhonePasswordAdmin", {
          body: {
            phoneNumber: formatted,
            newPassword,
            uid: cred.user.uid,
            user_id: cred.user.uid,
          },
          includeAuth: true,
          lang,
        });
      } catch (err) {
        // Only an account that does not exist yet (404) is set up instead;
        // any other refusal (wrong account type, expired session) stands.
        if (!(err instanceof ApiRejectedError) || err.statusCode !== 404) {
          await firebaseSignOut(auth).catch(() => {});
          throw err;
        }
        await callFunction("registerPhoneUserAdmin", {
          body: {
            phoneNumber: formatted,
            password: newPassword,
            uid: cred.user.uid,
            user_id: cred.user.uid,
            role: "admin",
          },
          includeAuth: true,
          lang,
        });
      }
    },
    [lang],
  );

  const sendForgotPasswordEmail = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    if (auth.currentUser) {
      await sendEmailVerification(auth.currentUser);
    }
  }, []);

  const refreshAuthUser = useCallback(async () => {
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    if (auth.currentUser.emailVerified) {
      await auth.currentUser.getIdToken(true).catch(() => {});
    }
    setUser(auth.currentUser);
    return auth.currentUser.emailVerified;
  }, []);

  const signOut = useCallback(async () => {
    if (typeof window !== "undefined") {
      localStorage.removeItem("chomnenh_company_id");
    }
    setProfile(null);
    setSettings(null);
    await firebaseSignOut(auth);
  }, []);

  const updateSettings = useCallback(async (partial: Partial<UserSettings>) => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    await setDoc(doc(db, "settings", uid), partial, { merge: true }).catch(() => {});
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        settings,
        loading,
        emailVerificationPending,
        signInWithEmail,
        signUpWithEmail,
        signInWithPhonePassword,
        signInWithGoogle,
        signInWithApple,
        sendPhoneOtp,
        verifyPhoneOtpSignIn,
        registerPhoneAccount,
        resetPhonePassword,
        sendForgotPasswordEmail,
        resendVerificationEmail,
        refreshAuthUser,
        signOut,
        updateSettings,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
