// نصوص الرسائل النصية
export const smsText = {
  otp: (code: string) => `رمز الدخول إلى حارة 34: ${code}\nصالح لمدة 5 دقائق. لا تشاركه مع أحد.`,
  consent: (playerFirstName: string, teamName: string, url: string) =>
    `حارة 34: سجّل فريق «${teamName}» ابنكم ${playerFirstName} في دوري الحارة. للموافقة على مشاركته افتح الرابط:\n${url}`,
};

export const smsNotify = {
  contactRequest: (org: string, playerFirstName: string, url: string) =>
    `حارة 34: كشّاف من «${org}» يطلب التواصل بخصوص ابنكم ${playerFirstName}. لا نعطيه رقمك إلا بموافقتك. للاطلاع والرد:\n${url}`,
  contactAcceptedGuardian: (scoutName: string, org: string, scoutPhone: string, playerFirstName: string) =>
    `حارة 34: وافقت على تواصل ${scoutName} من «${org}» بخصوص ${playerFirstName}. رقمه: ${scoutPhone}. التواصل بمبادرتك ومتى ما ناسبك.`,
  contactAcceptedScout: (playerName: string) =>
    `حارة 34: وافق ولي أمر ${playerName} على طلبك، وأرسلنا له رقمك ليتواصل معك.`,
  matchAssigned: (home: string, away: string, when: string) =>
    `حارة 34: أُسندت لك مباراة ${home} ضد ${away}${when ? ` (${when})` : ""}. التفاصيل في صفحة «مبارياتي».`,
  teamApproved: (team: string) => `حارة 34: اعتُمد فريق «${team}». بالتوفيق في دوري الحارة!`,
  applicationApproved: (kind: string) => `حارة 34: اعتُمد حسابك ${kind}. سجّل دخولك للبدء.`,
};
