import { useCountUp } from "../../hooks/useCountUp.js";

export default function AnimatedNumber({ value }) {
  const mostrado = useCountUp(Number(value) || 0);
  return <>{mostrado}</>;
}
