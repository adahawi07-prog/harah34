// نصوص الرسائل النصية
export const smsText = {
  otp: (code: string) => `رمز الدخول إلى حارة 34: ${code}\nصالح لمدة 5 دقائق. لا تشاركه مع أحد.`,
  consent: (playerFirstName: string, teamName: string, url: string) =>
    `حارة 34: سجّل فريق «${teamName}» ابنكم ${playerFirstName} في دوري الحارة. للموافقة على مشاركته افتح الرابط:\n${url}`,
};
