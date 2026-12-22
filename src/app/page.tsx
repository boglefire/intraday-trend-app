import Today from "./Today";

// 자료 요청을 화면 코드보다 먼저 보내 첫 표시를 앞당깁니다.
export default function Page() {
  return (
    <>
      <link rel="preload" href="/api/overview" as="fetch" crossOrigin="anonymous" />
      <Today />
    </>
  );
}
