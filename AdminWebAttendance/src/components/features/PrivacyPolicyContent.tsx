"use client";

import React from "react";
import { Mail, MapPin, ShieldCheck } from "lucide-react";
import { GlassCard } from "@/components/ui/GlassCard";
import { useI18n } from "@/providers/I18nProvider";
import {
  PrivacyIntroKm,
  PrivacySummaryKm,
  SECTIONS_KM,
} from "@/components/features/privacyPolicyKm";

export interface PolicySection {
  id: string;
  number: string;
  title: string;
  content: React.ReactNode;
}

const SECTIONS: PolicySection[] = [
  {
    id: "section-1",
    number: "1",
    title: "WHAT INFORMATION DO WE COLLECT?",
    content: (
      <div className="space-y-3">
        <div>
          <p className="font-semibold text-[var(--text-primary)]">
            Personal information you disclose to us
          </p>
          <p className="mt-1 italic text-[var(--text-secondary)]">
            In Short: We collect personal information that you provide to us.
          </p>
          <p className="mt-2">
            We collect personal information that you voluntarily provide to us when you register
            on the Services, express an interest in obtaining information about us or our products
            and Services, when you participate in activities on the Services, or otherwise when you
            contact us.
          </p>
        </div>
        <div>
          <p className="font-semibold text-[var(--text-primary)]">
            Personal Information Provided by You.
          </p>
          <p className="mt-1">
            The personal information that we collect depends on the context of your interactions
            with us and the Services, the choices you make, and the products and features you use.
            The personal information we collect may include the following:
          </p>
          <ul className="mt-1.5 list-disc space-y-1 pl-5">
            <li>names</li>
            <li>phone numbers</li>
            <li>email addresses</li>
            <li>passwords</li>
            <li>job titles</li>
            <li>contact or authentication data</li>
            <li>usernames</li>
            <li>contact preferences</li>
          </ul>
        </div>
        <div>
          <p className="font-semibold text-[var(--text-primary)]">Sensitive Information.</p>
          <p className="mt-1">We do not process sensitive information.</p>
        </div>
        <div>
          <p className="font-semibold text-[var(--text-primary)]">Social Media Login Data.</p>
          <p className="mt-1">
            We may provide you with the option to register with us using your existing social
            media account details, like your Facebook, X, or other social media account. If you
            choose to register in this way, we will collect certain profile information about you
            from the social media provider, as described in the section called &quot;HOW DO WE
            HANDLE YOUR SOCIAL LOGINS?&quot; below.
          </p>
        </div>
        <div>
          <p className="font-semibold text-[var(--text-primary)]">Application Data.</p>
          <p className="mt-1">
            If you use our application(s), we also may collect the following information if you
            choose to provide us with access or permission:
          </p>
          <ul className="mt-1.5 list-disc space-y-1.5 pl-5">
            <li>
              <span className="font-medium text-[var(--text-primary)]">
                Geolocation Information.
              </span>{" "}
              We may request access or permission to track location-based information from your
              mobile device, either continuously or while you are using our mobile application(s),
              to provide certain location-based services. If you wish to change our access or
              permissions, you may do so in your device&apos;s settings.
            </li>
            <li>
              <span className="font-medium text-[var(--text-primary)]">
                Mobile Device Access.
              </span>{" "}
              We may request access or permission to certain features from your mobile device,
              including your mobile device&apos;s social media accounts, storage, and other features.
              If you wish to change our access or permissions, you may do so in your device&apos;s
              settings.
            </li>
            <li>
              <span className="font-medium text-[var(--text-primary)]">
                Mobile Device Data.
              </span>{" "}
              We automatically collect device information (such as your mobile device ID, model,
              and manufacturer), operating system, version information and system configuration
              information, device and application identification numbers, browser type and
              version, hardware model, Internet service provider and/or mobile carrier, and
              Internet Protocol (IP) address (or proxy server). If you are using our application(s),
              we may also collect information about the phone network associated with your mobile
              device, your mobile device&apos;s operating system or platform, the type of mobile
              device you use, your mobile device&apos;s unique device ID, and information about the
              features of our application(s) you accessed.
            </li>
          </ul>
          <p className="mt-2">
            This information is primarily needed to maintain the security and operation of our
            application(s), for troubleshooting, and for our internal analytics and reporting
            purposes.
          </p>
          <p className="mt-1.5">
            All personal information that you provide to us must be true, complete, and accurate,
            and you must notify us of any changes to such personal information.
          </p>
        </div>
        <div>
          <p className="font-semibold text-[var(--text-primary)]">Google API</p>
          <p className="mt-1">
            Our use of information received from Google APIs will adhere to Google API Services
            User Data Policy, including the Limited Use requirements.
          </p>
        </div>
        <div>
          <p className="font-semibold text-[var(--text-primary)]">
            Information collected from other sources
          </p>
          <p className="mt-1 italic text-[var(--text-secondary)]">
            In Short: We may collect limited data from public databases, marketing partners, social
            media platforms, and other outside sources.
          </p>
          <p className="mt-1.5">
            In order to enhance our ability to provide relevant marketing, offers, and services to
            you and update our records, we may obtain information about you from other sources,
            such as public databases, joint marketing partners, affiliate programs, data providers,
            social media platforms, and from other third parties. This information includes mailing
            addresses, job titles, email addresses, phone numbers, intent data (or user behavior
            data), Internet Protocol (IP) addresses, social media profiles, social media URLs, and
            custom profiles, for purposes of targeted advertising and event promotion.
          </p>
          <p className="mt-1.5">
            If you interact with us on a social media platform using your social media account
            (e.g., Facebook or X), we receive personal information about you from such platforms
            such as your name, email address, and gender. You may have the right to withdraw your
            consent to processing your personal information. Any personal information that we
            collect from your social media account depends on your social media account&apos;s
            privacy settings. Please note that their own use of your information is not governed by
            this Privacy Notice.
          </p>
        </div>
      </div>
    ),
  },
  {
    id: "section-2",
    number: "2",
    title: "HOW DO WE PROCESS YOUR INFORMATION?",
    content: (
      <div className="space-y-2.5">
        <p className="italic text-[var(--text-secondary)]">
          In Short: We process your information to provide, improve, and administer our Services,
          communicate with you, for security and fraud prevention, and to comply with law. We may
          also process your information for other purposes with your consent.
        </p>
        <p className="font-semibold text-[var(--text-primary)]">
          We process your personal information for a variety of reasons, depending on how you
          interact with our Services, including:
        </p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            To facilitate account creation and authentication and otherwise manage user accounts.
            We may process your information so you can create and log in to your account, as well
            as keep your account in working order.
          </li>
          <li>
            To deliver and facilitate delivery of services to the user. We may process your
            information to provide you with the requested service.
          </li>
          <li>
            To respond to user inquiries/offer support to users. We may process your information
            to respond to your inquiries and solve any potential issues you might have with the
            requested service.
          </li>
          <li>
            To send administrative information to you. We may process your information to send you
            details about our products and services, changes to our terms and policies, and other
            similar information.
          </li>
          <li>
            To protect our Services. We may process your information as part of our efforts to
            keep our Services safe and secure, including fraud monitoring and prevention.
          </li>
          <li>
            To evaluate and improve our Services, products, marketing, and your experience. We may
            process your information when we believe it is necessary to identify usage trends,
            determine the effectiveness of our promotional campaigns, and to evaluate and improve
            our Services, products, marketing, and your experience.
          </li>
          <li>
            To comply with our legal obligations. We may process your information to comply with our
            legal obligations, respond to legal requests, and exercise, establish, or defend our
            legal rights.
          </li>
        </ul>
      </div>
    ),
  },
  {
    id: "section-3",
    number: "3",
    title: "WHEN AND WITH WHOM DO WE SHARE YOUR PERSONAL INFORMATION?",
    content: (
      <div className="space-y-2.5">
        <p className="italic text-[var(--text-secondary)]">
          In Short: We may share information in specific situations described in this section and/or
          with the following categories of third parties.
        </p>
        <p>
          <span className="font-semibold text-[var(--text-primary)]">
            Vendors, Consultants, and Other Third-Party Service Providers.
          </span>{" "}
          We may share your data with third-party vendors, service providers, contractors, or
          agents (&quot;third parties&quot;) who perform services for us or on our behalf and
          require access to such information to do that work. We have contracts in place with our
          third parties, which are designed to help safeguard your personal information. This means
          that they cannot do anything with your personal information unless we have instructed them
          to do it. They will also not share your personal information with any organization apart
          from us. They also commit to protect the data they hold on our behalf and to retain it for
          the period we instruct.
        </p>
        <p>The categories of third parties we may share personal information with are as follows:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Cloud Computing Services</li>
          <li>Data Storage Service Providers</li>
          <li>User Account Registration &amp; Authentication Services</li>
        </ul>
        <p>We also may need to share your personal information in the following situations:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <span className="font-medium text-[var(--text-primary)]">Business Transfers.</span> We
            may share or transfer your information in connection with, or during negotiations of,
            any merger, sale of company assets, financing, or acquisition of all or a portion of
            our business to another company.
          </li>
        </ul>
      </div>
    ),
  },
  {
    id: "section-4",
    number: "4",
    title: "HOW DO WE HANDLE YOUR SOCIAL LOGINS?",
    content: (
      <div className="space-y-2">
        <p className="italic text-[var(--text-secondary)]">
          In Short: If you choose to register or log in to our Services using a social media account,
          we may have access to certain information about you.
        </p>
        <p>
          Our Services offer you the ability to register and log in using your third-party social
          media account details (like your Facebook or X logins). Where you choose to do this, we
          will receive certain profile information about you from your social media provider. The
          profile information we receive may vary depending on the social media provider concerned,
          but will often include your name, email address, friends list, and profile picture, as
          well as other information you choose to make public on such a social media platform.
        </p>
        <p>
          We will use the information we receive only for the purposes that are described in this
          Privacy Notice or that are otherwise made clear to you on the relevant Services. Please
          note that we do not control, and are not responsible for, other uses of your personal
          information by your third-party social media provider. We recommend that you review their
          privacy notice to understand how they collect, use, and share your personal information,
          and how you can set your privacy preferences on their sites and apps.
        </p>
      </div>
    ),
  },
  {
    id: "section-5",
    number: "5",
    title: "HOW LONG DO WE KEEP YOUR INFORMATION?",
    content: (
      <div className="space-y-2">
        <p className="italic text-[var(--text-secondary)]">
          In Short: We keep your information for as long as necessary to fulfill the purposes
          outlined in this Privacy Notice unless otherwise required by law.
        </p>
        <p>
          We will only keep your personal information for as long as it is necessary for the
          purposes set out in this Privacy Notice, unless a longer retention period is required or
          permitted by law (such as tax, accounting, or other legal requirements). No purpose in
          this notice will require us keeping your personal information for longer than the period of
          time in which users have an account with us.
        </p>
        <p>
          When we have no ongoing legitimate business need to process your personal information, we
          will either delete or anonymize such information, or, if this is not possible (for
          example, because your personal information has been stored in backup archives), then we
          will securely store your personal information and isolate it from any further processing
          until deletion is possible.
        </p>
      </div>
    ),
  },
  {
    id: "section-6",
    number: "6",
    title: "HOW DO WE KEEP YOUR INFORMATION SAFE?",
    content: (
      <div className="space-y-2">
        <p className="italic text-[var(--text-secondary)]">
          In Short: We aim to protect your personal information through a system of organizational
          and technical security measures.
        </p>
        <p>
          We have implemented appropriate and reasonable technical and organizational security
          measures designed to protect the security of any personal information we process.
          However, despite our safeguards and efforts to secure your information, no electronic
          transmission over the Internet or information storage technology can be guaranteed to be
          100% secure, so we cannot promise or guarantee that hackers, cybercriminals, or other
          unauthorized third parties will not be able to defeat our security and improperly
          collect, access, steal, or modify your information. Although we will do our best to
          protect your personal information, transmission of personal information to and from our
          Services is at your own risk. You should only access the Services within a secure
          environment.
        </p>
      </div>
    ),
  },
  {
    id: "section-7",
    number: "7",
    title: "DO WE COLLECT INFORMATION FROM MINORS?",
    content: (
      <div className="space-y-2">
        <p className="italic text-[var(--text-secondary)]">
          In Short: We do not knowingly collect data from or market to children under 18 years of
          age.
        </p>
        <p>
          We do not knowingly collect, solicit data from, or market to children under 18 years of
          age, nor do we knowingly sell such personal information. By using the Services, you
          represent that you are at least 18 or that you are the parent or guardian of such a minor
          and consent to such minor dependent&apos;s use of the Services. If we learn that personal
          information from users less than 18 years of age has been collected, we will deactivate
          the account and take reasonable measures to promptly delete such data from our records. If
          you become aware of any data we may have collected from children under age 18, please
          contact us at{" "}
          <a href="mailto:chomnenhpos@gmail.com" className="font-semibold text-[var(--link)] underline">
            chomnenhpos@gmail.com
          </a>
          .
        </p>
      </div>
    ),
  },
  {
    id: "section-8",
    number: "8",
    title: "WHAT ARE YOUR PRIVACY RIGHTS?",
    content: (
      <div className="space-y-2">
        <p className="italic text-[var(--text-secondary)]">
          In Short: You may review, change, or terminate your account at any time, depending on your
          country, province, or state of residence.
        </p>
        <p>
          <span className="font-semibold text-[var(--text-primary)]">
            Withdrawing your consent:
          </span>{" "}
          If we are relying on your consent to process your personal information, which may be
          express and/or implied consent depending on the applicable law, you have the right to
          withdraw your consent at any time. You can withdraw your consent at any time by contacting
          us using the contact details provided below. However, this will not affect the lawfulness
          of processing before its withdrawal.
        </p>
        <p className="font-semibold text-[var(--text-primary)]">Account Information</p>
        <p>
          If you would at any time like to review or change the information in your account or
          terminate your account, you can log in to your account settings and update your user
          account or contact us using the contact information provided. Upon your request to
          terminate your account, we will deactivate or delete your account and information from our
          active databases. However, we may retain some information in our files to prevent fraud,
          troubleshoot problems, assist with any investigations, enforce our legal terms and/or
          comply with applicable legal requirements.
        </p>
        <p>
          If you have questions or comments about your privacy rights, you may email us at{" "}
          <a href="mailto:chomnenhpos@gmail.com" className="font-semibold text-[var(--link)] underline">
            chomnenhpos@gmail.com
          </a>
          .
        </p>
      </div>
    ),
  },
  {
    id: "section-9",
    number: "9",
    title: "CONTROLS FOR DO-NOT-TRACK FEATURES",
    content: (
      <p>
        Most web browsers and some mobile operating systems and mobile applications include a
        Do-Not-Track (&quot;DNT&quot;) feature or setting you can activate to signal your privacy
        preference not to have data about your online browsing activities monitored and collected.
        At this stage, no uniform technology standard for recognizing and implementing DNT signals
        has been finalized. As such, we do not currently respond to DNT browser signals or any
        other mechanism that automatically communicates your choice not to be tracked online. If a
        standard for online tracking is adopted that we must follow in the future, we will inform
        you about that practice in a revised version of this Privacy Notice.
      </p>
    ),
  },
  {
    id: "section-10",
    number: "10",
    title: "DO WE MAKE UPDATES TO THIS NOTICE?",
    content: (
      <div className="space-y-2">
        <p className="italic text-[var(--text-secondary)]">
          In Short: Yes, we will update this notice as necessary to stay compliant with relevant
          laws.
        </p>
        <p>
          We may update this Privacy Notice from time to time. The updated version will be indicated
          by an updated &quot;Revised&quot; date at the top of this Privacy Notice. If we make
          material changes to this Privacy Notice, we may notify you either by prominently posting a
          notice of such changes or by directly sending you a notification. We encourage you to
          review this Privacy Notice frequently to be informed of how we are protecting your
          information.
        </p>
      </div>
    ),
  },
  {
    id: "section-11",
    number: "11",
    title: "HOW CAN YOU CONTACT US ABOUT THIS NOTICE?",
    content: (
      <div className="space-y-3">
        <p>
          If you have questions or comments about this notice, you may email us at{" "}
          <a href="mailto:chomnenhpos@gmail.com" className="font-semibold text-[var(--link)] underline">
            chomnenhpos@gmail.com
          </a>{" "}
          or contact us by post at:
        </p>
        <div className="rounded-2xl border apple-hairline bg-[var(--bg-subtle)] p-4 text-xs">
          <p className="font-bold text-[var(--text-primary)]">Chomnenh Technology</p>
          <p className="mt-1 flex items-center gap-1.5 text-[var(--text-secondary)]">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--link)]" />
            14 D BETON SENSOK PHNOM PENH, Phnom Penh, 120101 121208, Cambodia
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-[var(--text-secondary)]">
            <Mail className="h-3.5 w-3.5 shrink-0 text-[#C6A033]" />
            chomnenhpos@gmail.com
          </p>
        </div>
      </div>
    ),
  },
  {
    id: "section-12",
    number: "12",
    title: "HOW CAN YOU REVIEW, UPDATE, OR DELETE THE DATA WE COLLECT FROM YOU?",
    content: (
      <p>
        Based on the applicable laws of your country, you may have the right to request access to
        the personal information we collect from you, details about how we have processed it,
        correct inaccuracies, or delete your personal information. You may also have the right to
        withdraw your consent to our processing of your personal information. These rights may be
        limited in some circumstances by applicable law. To request to review, update, or delete
        your personal information, please contact{" "}
        <a href="mailto:chomnenhpos@gmail.com" className="font-semibold text-[var(--link)] underline">
          chomnenhpos@gmail.com
        </a>
        .
      </p>
    ),
  },
];

export function PrivacyPolicyContent({ embedded = false }: { embedded?: boolean }) {
  const { lang, t } = useI18n();
  const km = lang === "km";
  const sections = km ? SECTIONS_KM : SECTIONS;
  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const inner = (
    <div className="space-y-5 text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">
      <div className="space-y-2 border-b apple-hairline pb-4">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--link)]">
          <ShieldCheck className="h-4 w-4" />
          {t("privacyLastUpdated")}
        </div>
        {km ? (
          <PrivacyIntroKm />
        ) : (
          <>
        <p>
          This Privacy Notice for <strong className="text-[var(--text-primary)]">Chomnenh Technology</strong>{" "}
          (&quot;we,&quot; &quot;us,&quot; or &quot;our&quot;), describes how and why we might
          access, collect, store, use, and/or share (&quot;process&quot;) your personal information
          when you use our services (&quot;Services&quot;), including when you:
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            Download and use our mobile application (<strong>Chomnenh HR</strong>), or any other
            application of ours that links to this Privacy Notice.
          </li>
          <li>
            Use Attendance Management System. Chomnenh HR is an Attendance Management System
            designed to help administrators track, monitor, and manage employee or student
            attendance records.
          </li>
          <li>Engage with us in other related ways, including any marketing or events.</li>
        </ul>
        <p>
          <strong className="text-[var(--text-primary)]">Questions or concerns?</strong> Contact us
          at{" "}
          <a href="mailto:chomnenhpos@gmail.com" className="font-semibold text-[var(--link)] underline">
            chomnenhpos@gmail.com
          </a>
          . If you do not agree with our policies and practices, please do not use our Services.
        </p>
          </>
        )}
      </div>

      {/* Summary of Key Points */}
      <div className="space-y-2 rounded-2xl border apple-hairline bg-[var(--bg-subtle)] p-4">
        <h2 className="text-sm font-bold text-[var(--text-primary)]">{t("summaryKeyPoints")}</h2>
        {km ? (
          <PrivacySummaryKm />
        ) : (
        <p>
          <strong className="text-[var(--text-primary)]">Personal Information:</strong> Processed
          depending on how you interact with Chomnenh HR.{" "}
          <strong className="text-[var(--text-primary)]">Sensitive Information:</strong> We do not
          process sensitive personal information.{" "}
          <strong className="text-[var(--text-primary)]">Security:</strong> Adequate organizational
          and technical safeguards are in place.{" "}
          <strong className="text-[var(--text-primary)]">Rights:</strong> Exercise your privacy
          rights anytime via{" "}
          <a href="mailto:chomnenhpos@gmail.com" className="font-semibold text-[var(--link)] underline">
            chomnenhpos@gmail.com
          </a>
          .
        </p>
        )}
      </div>

      {/* Interactive Table of Contents */}
      <div className="space-y-2">
        <h2 className="text-sm font-bold text-[var(--text-primary)]">{t("tableOfContents")}</h2>
        <div className="grid gap-1.5 sm:grid-cols-2">
          {sections.map((sec) => (
            <button
              key={sec.id}
              type="button"
              onClick={() => scrollToSection(sec.id)}
              className="flex items-center gap-2 rounded-xl border apple-hairline bg-[var(--bg-elevated)] px-3 py-2 text-left text-xs font-medium text-[var(--link)] transition-colors hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[var(--link)]/12 text-[10px] font-bold">
                {sec.number}
              </span>
              <span className="truncate">{sec.title}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Sections 1 - 12 */}
      <div className="space-y-5 pt-1">
        {sections.map((sec) => (
          <section key={sec.id} id={sec.id} className="scroll-mt-24 space-y-2 border-t apple-hairline pt-4">
            <h3 className="text-sm font-bold text-[var(--text-primary)] sm:text-base">
              {sec.number}. {sec.title}
            </h3>
            {sec.content}
          </section>
        ))}
      </div>
    </div>
  );

  if (embedded) return inner;
  return <GlassCard padding="lg">{inner}</GlassCard>;
}
