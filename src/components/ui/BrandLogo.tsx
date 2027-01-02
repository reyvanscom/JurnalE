export function BrandLogo({ size = 32 }: { size?: number }) {
  return (
    <img
      src="./assets/aistudio/logo-jurnale-hd-2048_5ad93a1c.png"
      alt="Logo JurnalE"
      width={size}
      height={size}
      className="shrink-0 object-contain select-none"
    />
  );
}
