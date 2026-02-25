import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/server-session";

export default async function RootPage() {
  const session = await getSessionUser();
  
  // 如果用户已登录，重定向到课程目录
  if (session) {
    redirect("/course-catalog");
  }
  
  // 如果用户未登录，重定向到登录页面
  redirect("/login");
}
