"use client";

import Link from "next/link";
import { ChangeEvent, FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../../../lib/supabase/client";

export default function EditProfilePage() {
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      try {
        const supabase = createClient();
        const { data, error: authError } = await supabase.auth.getUser();
        if (authError || !data.user) {
          router.replace("/login");
          return;
        }

        if (!active) return;
        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("username, display_name, avatar_url")
          .eq("id", data.user.id)
          .single();

        if (profileError) {
          throw new Error(
            profileError.message.includes("permission")
              ? "BrilliMoves could not access your profile. Check the profiles table permissions in Supabase."
              : "Your profile record could not be loaded. Please refresh or contact support."
          );
        }

        if (!active) return;
        setDisplayName(profile.display_name || "");
        setUsername(profile.username || "");
        const savedAvatar = profile.avatar_url || "";
        setAvatarUrl(savedAvatar);
        setPreviewUrl(savedAvatar);
        setEmail(data.user.email || "");
      } catch {
        if (active) setError("Unable to load your profile. Please refresh.");
      } finally {
        if (active) setLoading(false);
      }
    }

    loadProfile();
    return () => {
      active = false;
    };
  }, [router]);

  function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setError("");
    if (!file.type.startsWith("image/")) {
      setError("Please choose an image file.");
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setError("Please choose an image smaller than 3 MB.");
      return;
    }

    setAvatarFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    const cleanName = displayName.trim();
    const cleanUsername = username.trim().toLowerCase();

    if (cleanName.length < 2 || cleanName.length > 40) {
      setError("Display name must be between 2 and 40 characters.");
      setSaving(false);
      return;
    }
    if (!/^[a-z0-9_]{3,20}$/.test(cleanUsername)) {
      setError("Username must be 3–20 characters using letters, numbers or underscores.");
      setSaving(false);
      return;
    }

    try {
      const supabase = createClient();
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData.user) throw new Error("Please sign in again.");

      let nextAvatarUrl = avatarUrl;

      if (avatarFile) {
        const extension = avatarFile.name.split(".").pop()?.toLowerCase() || "jpg";
        const filePath = `${userData.user.id}/avatar-${Date.now()}.${extension}`;
        const { error: uploadError } = await supabase.storage
          .from("avatars")
          .upload(filePath, avatarFile, {
            cacheControl: "3600",
            upsert: true,
            contentType: avatarFile.type,
          });

        if (uploadError) {
          throw new Error(
            uploadError.message.includes("Bucket not found")
              ? 'The "avatars" storage bucket has not been created in Supabase yet.'
              : uploadError.message
          );
        }

        const { data: publicUrlData } = supabase.storage
          .from("avatars")
          .getPublicUrl(filePath);
        nextAvatarUrl = publicUrlData.publicUrl;
      }

      const { data: existingUsername, error: usernameCheckError } = await supabase
        .from("profiles")
        .select("id")
        .eq("username", cleanUsername)
        .neq("id", userData.user.id)
        .maybeSingle();

      if (usernameCheckError) {
        throw new Error(
          `Username check failed: ${usernameCheckError.message} (Code: ${usernameCheckError.code})`
        );
      }
      if (existingUsername) {
        throw new Error("That username is already taken. Please choose another.");
      }

      const { error: updateError } = await supabase
        .from("profiles")
        .update({
          display_name: cleanName,
          username: cleanUsername,
          avatar_url: nextAvatarUrl,
        })
        .eq("id", userData.user.id);

      if (updateError) {
        if (updateError.code === "23505") {
          throw new Error("That username is already taken. Please choose another.");
        }
        throw updateError;
      }

      setUsername(cleanUsername);
      setDisplayName(cleanName);
      setAvatarUrl(nextAvatarUrl);
      setAvatarFile(null);
      setMessage("Your profile has been updated.");
      router.refresh();
      window.setTimeout(() => router.push("/profile"), 900);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not update your profile. Please try again."
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <main className="bm-edit-page"><section className="bm-edit-card">Loading your profile…</section></main>;
  }

  const initials = displayName
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <main className="bm-edit-page">
      <section className="bm-edit-card">
        <Link href="/profile" className="bm-edit-back">← Back to profile</Link>
        <span className="bm-edit-kicker">YOUR BRILLIMOVES IDENTITY</span>
        <h1>Edit profile</h1>
        <p className="bm-edit-intro">Make your profile yours. Your changes will be saved to your BrilliMoves account.</p>

        <form onSubmit={handleSubmit} className="bm-edit-form">
          <div className="bm-avatar-editor">
            <div className="bm-avatar-preview">
              {previewUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={previewUrl} alt="Profile preview" />
              ) : (
                <span>{initials || "♟"}</span>
              )}
            </div>
            <div className="bm-avatar-controls">
              <strong>Profile picture</strong>
              <p>Choose a JPG, PNG or WebP image. Maximum size: 3 MB.</p>
              <label className="bm-upload-button">
                Choose image
                <input type="file" accept="image/*" onChange={handleAvatarChange} />
              </label>
            </div>
          </div>

          <label className="bm-edit-label">
            Display name
            <input
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              placeholder="Your display name"
              minLength={2}
              maxLength={40}
              required
            />
            <span>This name appears on your public profile.</span>
          </label>

          <label className="bm-edit-label">
            Username
            <div className="bm-username-input">
              <span>@</span>
              <input
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                placeholder="your_username"
                minLength={3}
                maxLength={20}
                pattern="[A-Za-z0-9_]{3,20}"
                required
              />
            </div>
            <span>3–20 characters. Letters, numbers and underscores only. Usernames must be unique.</span>
          </label>

          <label className="bm-edit-label">
            Email address
            <input value={email} readOnly disabled />
            <span>Email changes are managed separately for account security.</span>
          </label>

          {error && <p className="bm-edit-feedback is-error" role="alert">{error}</p>}
          {message && <p className="bm-edit-feedback is-success" role="status">{message}</p>}

          <div className="bm-edit-actions">
            <Link href="/profile" className="bm-edit-cancel">Cancel</Link>
            <button type="submit" disabled={saving}>
              {saving ? "Saving changes…" : "Save profile"}
            </button>
          </div>
        </form>
      </section>

      <style>{`
        .bm-edit-page{min-height:calc(100vh - 78px);display:grid;place-items:start center;padding:45px 18px 80px;background:radial-gradient(ellipse at 50% 0%,rgba(54,214,197,.09),transparent 45%),var(--paper);color:var(--ink)}
        .bm-edit-card{width:min(100%,650px);padding:clamp(23px,5vw,42px);border:1px solid rgba(54,214,197,.17);border-radius:16px;background:linear-gradient(145deg,#102238,#0b192a);box-shadow:0 24px 70px rgba(0,0,0,.25)}
        .bm-edit-back{display:inline-block;margin-bottom:30px;color:var(--teal);font-size:.8rem;font-weight:750}
        .bm-edit-kicker{display:block;color:var(--gold);font-size:.63rem;font-weight:850;letter-spacing:.14em}
        .bm-edit-card h1{margin:8px 0;font-family: var(--font-dm-sans),Arial,sans-serif;font-size:clamp(2rem,5vw,2.7rem);letter-spacing:-.05em}
        .bm-edit-intro{margin:0 0 28px;color:var(--muted);font-size:.88rem;line-height:1.7}
        .bm-edit-form{display:grid;gap:22px}
        .bm-avatar-editor{display:flex;align-items:center;gap:18px;padding:17px;border:1px solid rgba(154,172,194,.13);border-radius:11px;background:rgba(5,17,30,.35)}
        .bm-avatar-preview{display:grid;place-items:center;flex:0 0 88px;width:88px;height:88px;overflow:hidden;border:1px solid rgba(54,214,197,.3);border-radius:14px;background:linear-gradient(145deg,#173d4b,#102238);color:#eafffb;font-size:2rem;font-weight:800}
        .bm-avatar-preview img{width:100%;height:100%;object-fit:cover}
        .bm-avatar-controls strong{font-size:.88rem}
        .bm-avatar-controls p{margin:5px 0 10px;color:var(--muted);font-size:.72rem;line-height:1.5}
        .bm-upload-button{display:inline-flex;align-items:center;min-height:34px;padding:7px 11px;border:1px solid rgba(54,214,197,.3);border-radius:6px;color:var(--teal);font-size:.72rem;font-weight:800;cursor:pointer}
        .bm-upload-button input{display:none}
        .bm-edit-label{display:grid;gap:8px;color:var(--ink);font-size:.8rem;font-weight:750}
        .bm-edit-label input{width:100%;min-height:47px;padding:11px 13px;border:1px solid var(--line);border-radius:7px;outline:none;background:#081626;color:var(--ink);font:inherit;font-weight:500}
        .bm-edit-label input:focus{border-color:var(--teal);box-shadow:0 0 0 3px rgba(54,214,197,.09)}
        .bm-edit-label input:disabled{opacity:.65;cursor:not-allowed}
        .bm-edit-label>span:last-child{color:var(--muted);font-size:.68rem;font-weight:450;line-height:1.5}
        .bm-username-input{display:flex;align-items:center;min-height:47px;padding-left:13px;border:1px solid var(--line);border-radius:7px;background:#081626}
        .bm-username-input:focus-within{border-color:var(--teal);box-shadow:0 0 0 3px rgba(54,214,197,.09)}
        .bm-username-input>span{color:var(--teal);font-weight:800}
        .bm-username-input input{min-height:44px;border:0;background:transparent;box-shadow:none!important}
        .bm-edit-feedback{margin:0;padding:11px 13px;border-radius:7px;font-size:.78rem;line-height:1.5}
        .bm-edit-feedback.is-error{background:rgba(255,100,100,.08);color:#ffaaaa}
        .bm-edit-feedback.is-success{background:rgba(54,214,197,.08);color:var(--teal)}
        .bm-edit-actions{display:flex;justify-content:flex-end;gap:10px;padding-top:5px}
        .bm-edit-cancel,.bm-edit-actions button{display:inline-flex;align-items:center;justify-content:center;min-height:43px;padding:10px 17px;border-radius:7px;font-size:.78rem;font-weight:800}
        .bm-edit-cancel{border:1px solid var(--line);color:var(--muted)}
        .bm-edit-actions button{border:0;background:linear-gradient(110deg,#20a99f,#55e2d0);color:#04151b;cursor:pointer}
        .bm-edit-actions button:disabled{opacity:.6;cursor:wait}
        @media(max-width:480px){.bm-edit-page{padding:25px 13px 55px}.bm-avatar-editor{align-items:flex-start;gap:13px}.bm-avatar-preview{flex-basis:70px;width:70px;height:70px}.bm-edit-actions>*{flex:1}}
      `}</style>
    </main>
  );
}
