/* eslint-disable @next/next/no-img-element -- Private signed profile images. */
"use client";
import { DashboardSkeleton, DetailSkeleton } from "@/components/common/skeleton";
import { Text } from "@astryxdesign/core/Text";
import { Token } from "@astryxdesign/core/Token";
import { ProofShowcase, type ShowcaseAction } from "@/components/proof-showcase";
import { pageFiles } from "@/lib/proof-cover";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, Fragment } from "react";
import {
  Archive,
  ArchiveRestore,
  ExternalLink,
  Pencil,
  Send,
  Trash2,
} from "lucide-react";
import {
  EmptyState,
  LoadingSkeleton,
} from "@/components/common";
import {
  archiveProof,
  deleteProof,
  emptyAppData,
  getProof,
  restoreProof,
  submitProofForReview,
  useAppData,
  useAuthProfile,
  } from "@/lib/data";
import type {
  ProofDto,
} from "@/types";
import {
  DataProfileProps,
  Unknown,
} from "./shared";
import { LoginForm } from "@/components/auth/login-form";
import { publicAppHref } from "@/lib/role-apps";
import { WrongWorkspace } from "@/components/auth/auth-guard";
import { formatEnumLabel } from "@/lib/utils";

// Every workspace URL shares one route, so each page is loaded on its own; otherwise all of them ship with the first.
const loading = () => <DetailSkeleton label="Loading page" />;
const HomePage = dynamic(() => import("./home-page").then(m => m.HomePage), { loading });
const ProofsPage = dynamic(() => import("./proofs-page").then(m => m.ProofsPage), { loading });
const OpportunitiesPage = dynamic(() => import("./opportunities-page").then(m => m.OpportunitiesPage), { loading });
const OpportunityDetail = dynamic(() => import("./opportunity-detail").then(m => m.OpportunityDetail), { loading });
const ApplicationsPage = dynamic(() => import("./applications-page").then(m => m.ApplicationsPage), { loading });
const ApplicationDetail = dynamic(() => import("./application-detail").then(m => m.ApplicationDetail), { loading });
const BookmarksPage = dynamic(() => import("./bookmarks-page").then(m => m.BookmarksPage), { loading });
const NotificationsPage = dynamic(() => import("./notifications-page").then(m => m.NotificationsPage), { loading });
const ConversationWorkspace = dynamic(() => import("./conversation-workspace").then(m => m.ConversationWorkspace), { loading });
const ChallengesPage = dynamic(() => import("./challenges-page").then(m => m.ChallengesPage), { loading });
const ChallengeDetail = dynamic(() => import("./challenge-detail").then(m => m.ChallengeDetail), { loading });
const BuilderOnboarding = dynamic(() => import("./onboarding-page").then(m => m.BuilderOnboarding), { loading });
const ProofEditor = dynamic(() => import("./proof-editor").then(m => m.ProofEditor), { loading });
const ProofStart = dynamic(() => import("./github-import").then(m => m.ProofStart), { loading });
const SettingsWorkspace = dynamic(() => import("./settings-workspace").then(m => m.SettingsWorkspace), { loading });
const BuilderProfilePage = dynamic(() => import("./builder-profile").then(m => m.BuilderProfilePage), { loading });
const ExplorePage = dynamic(() => import("./social-pages").then(m => m.ExplorePage), { loading });
const ExploreProofPage = dynamic(() => import("./social-pages").then(m => m.ExploreProofPage), { loading });
const FollowingPage = dynamic(() => import("./social-pages").then(m => m.FollowingPage), { loading });

export function PortalPage({ segments }: { segments: string[] }) {
  const authProfile = useAuthProfile();
  const appData = useAppData(authProfile.profile?.id ?? null);
  const page = segments[0] || "dashboard";
  if (authProfile.loading)
    return <LoadingSkeleton />;
  if(authProfile.error)return <div><EmptyState title="Could not load your account" description={authProfile.error}/><button className="btn btn-primary" onClick={()=>window.location.reload()}>Try again</button></div>;
  if (!authProfile.profile) return <LoginForm />;
  if (authProfile.profile.role !== "user")
    return (
      <WrongWorkspace
        role={authProfile.profile.role || "unknown"}
        expected="user"
      />
    );
  if (!authProfile.hasBuilderProfile || page === "onboarding") {
    return <BuilderOnboarding profile={authProfile.profile} data={appData.data} onComplete={() => window.location.assign("/user/dashboard")} />;
  }
  const profile = authProfile.profile;
  if (appData.loading) return <DashboardSkeleton />;
  if (appData.error)
    return (
      <EmptyState
        title="Couldn't load your workspace"
        description={appData.error}
        action={<button className="btn btn-primary" onClick={()=>window.location.reload()}>Try again</button>}
      />
    );
  const data = appData.data || emptyAppData;

  if (page === "dashboard") return <HomePage data={data} profile={profile} />;
  if (page === "proofs" && segments[1] === "new")
    return <ProofForm data={data} profile={profile} />;
  if (page === "proofs" && segments.length === 1)
    return <ProofsPage />;
  if (page === "proofs" && segments[1])
    return <OwnerProofPage id={segments[1]} data={data} profile={profile} />;
  if (page === "opportunities" && segments.length === 1)
    return <OpportunitiesPage />;
  if (page === "opportunities" && segments[1] && segments[2])
    return (
      <OpportunityDetail
        companySlug={segments[1]}
        slug={segments[2]}
      />
    );
  if (page === "challenges")
    return segments[1] ? <ChallengeDetail challengeId={segments[1]} /> : <ChallengesPage />;
  if (page === "explore" && segments[1]) return <ExploreProofPage slug={decodeURIComponent(segments[1])} viewer={profile} />;
  if (page === "explore") return <ExplorePage data={data} />;
  if (page === "profile") return <BuilderProfilePage username={profile.username} viewer={profile} />;
  if (page === "builders" && segments[1]) return <BuilderProfilePage username={decodeURIComponent(segments[1])} viewer={profile} />;
  if (page === "messages") return <ConversationWorkspace userId={profile.id} profileBase="/user/messages" />;
  if (page === "notifications") return <NotificationsPage />;
  if (page === "applications" && segments[1]) return <ApplicationDetail id={segments[1]} />;
  if (page === "applications") return <ApplicationsPage />;
  if (page === "bookmarks") return <BookmarksPage />;
  if (page === "following") return <FollowingPage />;
  if (page === "settings") return <SettingsWorkspace profile={profile} data={data} />;
  return <Unknown />;
}


function ProofForm({ data }: DataProfileProps) { return <ProofStart data={data}/>; }

function OwnerProofPage({ id, data }: { id: string } & DataProfileProps) {
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
  const { profile } = useAuthProfile();
  // The editor is open exactly when the URL says ?edit=1, so the editor's Exit link (same path,
  // no query) closes it, and a reload or a shared link reopens the same view.
  const editing = useSearchParams().get("edit") === "1";
  const [proof, setProof] = useState<ProofDto | undefined>(
    data.proofs.find((item) => item.id === id)
  );

  // Refetch on leaving the editor, so the owner view shows what was just saved.
  useEffect(() => { getProof(id).then(p => setProof(p)).catch(e => setFailure(e.message)); }, [id, editing]);
  if (!proof) return message ? <p role="alert">{message}</p> : <DetailSkeleton label="Loading proof" />;
  if (editing) return <ProofEditor data={data} initial={proof}/>;
  const editable = ["DRAFT","PUBLISHED","FEATURED"].includes(proof.status);
  const isLive = proof.status === "PUBLISHED" || proof.status === "FEATURED";
  const publicUrl = publicAppHref(`/proofs/${proof.slug}`);
  const shared = isLive && proof.visibility !== "PRIVATE";
  const actions: ShowcaseAction[] = [
    ...(editable ? [{ key: "edit", label: proof.status === "DRAFT" ? "Continue editing" : "Edit", icon: Pencil, href: `/user/proofs/${proof.id}?edit=1`, primary: true, endName: "Edit this proof" }] : []),
    ...(proof.status === "ARCHIVED" ? [{ key: "restore", label: "Restore", icon: ArchiveRestore, onPress: () => void moveTo("restore"), primary: true, busy, endName: "Restore this proof" }] : []),
    ...(proof.status === "DRAFT" ? [{ key: "publish", label: busy ? "Publishing…" : "Publish", name: "Publish proof", icon: Send, onPress: () => void submit(), busy }] : []),
    ...(shared ? [{ key: "public", label: "Public page", icon: ExternalLink, href: publicUrl }] : []),
  ];
  const overflow: ShowcaseAction[] = editable ? [
    { key: "archive", label: "Archive", icon: Archive, onPress: () => void moveTo("archive"), disabled: busy },
    { key: "delete", label: "Delete", icon: Trash2, onPress: () => void handleDelete(), disabled: busy },
  ] : [];

  async function submit() {
    setBusy(true);
    setMessage(""); setFailure("");
    try {
      const updated = await submitProofForReview(proof!.id);
      setProof(updated);
      setMessage("Proof published.");
    } catch (error) {
      setFailure(
        error instanceof Error ? error.message : "Could not publish this proof."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!proof) return;
    if (!window.confirm(`Delete "${proof.title || "this proof"}"? This cannot be undone.`)) return;
    setBusy(true);
    try {
      await deleteProof(proof.id);
      window.location.assign("/user/proofs");
    } catch (error) {
      setFailure(
        error instanceof Error ? error.message : "Could not delete this proof."
      );
      setBusy(false);
    }
  }

  async function moveTo(action: "archive" | "restore") {
    setBusy(true);
    try {
      const proofId = proof!.id;
      if (action === "archive") await archiveProof(proofId);
      else await restoreProof(proofId);
      // Transition responses contain the updated record without its evidence
      // and skill relations. Reload the owner detail before rendering it.
      setProof(await getProof(proofId));
      setMessage(action === "archive" ? "Proof archived." : "Proof restored.");
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Action failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <ProofShowcase
      proof={{ ...proof, files: pageFiles(proof) }}
      owner={{ name: profile?.name || "You", username: profile?.username, avatarUrl: profile?.avatarUrl, href: "/user/profile" }}
      back={{ href: "/user/proofs", label: "My proofs" }}
      status={<><Token label={formatEnumLabel(proof.status)} color={isLive ? "green" : proof.status === "DRAFT" ? "yellow" : "default"} /><Token label={formatEnumLabel(proof.visibility)} /></>}
      notice={failure ? <Text as="p" className="notice notice-danger"><span role="alert">{failure}</span></Text> : message ? <Text as="p" className="notice notice-success"><span role="status">{message}</span></Text> : undefined}
      actions={actions}
      overflow={overflow}
      share={shared ? publicUrl : undefined}
    />
  );
}

